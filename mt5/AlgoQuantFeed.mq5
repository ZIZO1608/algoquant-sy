//+------------------------------------------------------------------+
//| AlgoQuant Feed                                                   |
//| Sends this broker's live prices, chart history and MetaTrader's  |
//| economic calendar to the AlgoQuant website.                      |
//|                                                                  |
//| It only reads prices. It has no code that opens, changes or      |
//| closes a trade, and sends nothing about the account.             |
//|                                                                  |
//| Setup: Tools > Options > Expert Advisors > Allow WebRequest for  |
//|        https://trading.algoquant-sy.com                          |
//|        then drop this on ONE chart and paste the feed key.       |
//+------------------------------------------------------------------+
#property copyright "AlgoQuant"
#property version   "2.10"
#property strict

input string FeedKey     = "";                                  // Feed key (MT5_FEED_KEY on the server)
input string SiteUrl     = "https://trading.algoquant-sy.com";  // Website
input string SymbolNames = "";                                  // Only if one is not found, e.g. USOIL=WTI.,US30=DJ30.

#define HISTORY_BARS 120
#define MARKETS 18
#define CHARTS 14       // the first ones have charts; the rest are only prices, for the currency heatmap
#define CHART_BARS 300
#define FRAMES 6
#define CHUNKS 4        // how many charts go with each message
#define CALENDAR_SECONDS 300
#define STUDY 11        // the first ones are also tested on the website: it gets years of their history, once
#define DEEP_FRAMES 3
#define DEEP_BARS 1500  // how many bars of it go with each message

string ids[MARKETS]   = {"XAUUSD","XAGUSD","EURUSD","GBPUSD","USDJPY","USOIL","US500","NAS100","US30",
                         "BTCUSD","ETHUSD","SOLUSD","XRPUSD","BNBUSD","AUDUSD","USDCHF","USDCAD","NZDUSD"};
string names[MARKETS] = {"XAUUSD,GOLD","XAGUSD,SILVER","EURUSD","GBPUSD","USDJPY",
                         "USOIL,WTI,XTIUSD,USOUSD,CRUDE","US500,SPX500,SP500,USA500","NAS100,USTEC,US100,NDX100,USA100","US30,DJ30,WS30,DJI30,USA30",
                         "BTCUSD,BTCUSDT,BITCOIN","ETHUSD,ETHUSDT,ETHEREUM","SOLUSD,SOLUSDT,SOLANA","XRPUSD,XRPUSDT,RIPPLE","BNBUSD,BNBUSDT",
                         "AUDUSD","USDCHF","USDCAD","NZDUSD"};
ENUM_TIMEFRAMES frames[FRAMES] = {PERIOD_M1, PERIOD_M5, PERIOD_M15, PERIOD_H1, PERIOD_H4, PERIOD_D1};
string frameNames[FRAMES]      = {"M1", "M5", "M15", "H1", "H4", "D1"};
string symbols[MARKETS];
bool   needHistory = true;
string found = "", lastNote = "";
uint   pauseUntil = 0;
bool   sent[CHARTS][FRAMES];   // the website has the full history of this chart
int    nextChart = 0;
long   lastShift = 0;
datetime calendarAt = 0;       // when the calendar was last sent
//--- the history upload: hourly bars for 3 years, daily for over 10, 5-minute for 12 weeks
ENUM_TIMEFRAMES deepFrames[DEEP_FRAMES] = {PERIOD_H1, PERIOD_D1, PERIOD_M5};
string deepNames[DEEP_FRAMES] = {"H1", "D1", "M5"};
int    deepWant[DEEP_FRAMES]  = {19500, 2900, 18500};
int    deepAt = -1;            // market * DEEP_FRAMES + frame, -1 when there is nothing to upload
int    deepFrom = 0, deepTries = 0, deepCount = -1;
datetime deepEnded = 0;
MqlRates deep[];

//+------------------------------------------------------------------+
int OnInit()
  {
   if(StringLen(FeedKey) < 24)
     {
      Alert("AlgoQuant Feed: paste the feed key in the Inputs tab.");
      return(INIT_PARAMETERS_INCORRECT);
     }
   found = "";
   for(int i = 0; i < MARKETS; i++)
     {
      symbols[i] = FindSymbol(ids[i], names[i]);
      found += ids[i] + " = " + (symbols[i] == "" ? "NOT FOUND" : symbols[i]) + "\n";
      Print("AlgoQuant Feed: ", ids[i], " = ", symbols[i] == "" ? "NOT FOUND" : symbols[i]);
     }
   needHistory = true;
   ForgetCharts();
   EventSetTimer(1);
   Note("Connecting...");
   return(INIT_SUCCEEDED);
  }

void OnDeinit(const int reason) { EventKillTimer(); Comment(""); }
void OnTick() { }

void Note(const string text)
  {
   if(text != lastNote)
      Print("AlgoQuant Feed: ", text);
   lastNote = text;
   Comment("AlgoQuant Feed\n", text, "\n\n", found);
  }

//--- the name typed in the inputs, then the exact name, then the shortest name that starts with it (XAUUSD -> XAUUSD.)
string FindSymbol(const string id, const string candidates)
  {
   string typed[];
   int n = StringSplit(SymbolNames, ',', typed);
   for(int i = 0; i < n; i++)
     {
      string pair[];
      if(StringSplit(typed[i], '=', pair) != 2)
         continue;
      StringTrimLeft(pair[0]);  StringTrimRight(pair[0]);
      StringTrimLeft(pair[1]);  StringTrimRight(pair[1]);
      if(pair[0] == id)
         return(SymbolSelect(pair[1], true) ? pair[1] : "");
     }
   string list[];
   n = StringSplit(candidates, ',', list);
   for(int i = 0; i < n; i++)
     {
      string best = "";
      for(int k = SymbolsTotal(false) - 1; k >= 0; k--)
        {
         string s = SymbolName(k, false);
         string upper = s;
         StringToUpper(upper);
         // a letter or digit right after the name is another market (GOLDEUR, US300)
         if(StringFind(upper, list[i]) != 0)
            continue;
         ushort next = StringLen(upper) > StringLen(list[i]) ? StringGetCharacter(upper, StringLen(list[i])) : 0;
         if((next >= 'A' && next <= 'Z') || (next >= '0' && next <= '9'))
            continue;
         if(best == "" || StringLen(s) < StringLen(best))
            best = s;
        }
      if(best != "" && SymbolSelect(best, true))
         return(best);
     }
   return("");
  }

//--- the broker's clock against UTC, to the half hour
long OffsetSeconds() { return((long)MathRound((double)(TimeTradeServer() - TimeGMT()) / 1800.0) * 1800); }

void ForgetCharts()
  {
   for(int i = 0; i < CHARTS; i++)
      for(int f = 0; f < FRAMES; f++)
         sent[i][f] = false;
   nextChart = 0;
   calendarAt = 0;
  }

bool IsCrypto(const int i) { return(i >= 9 && i < CHARTS); }

//--- H = a chart's whole history, B = its last bars. A daily bar keeps the broker's date, the others are in UTC.
string ChartLines(const int i, const int f, const bool full)
  {
   MqlRates bars[];
   int n = symbols[i] == "" ? 0 : CopyRates(symbols[i], frames[f], 0, full ? CHART_BARS : 3, bars);
   if(n <= 0)
      return("");
   int d = (int)SymbolInfoInteger(symbols[i], SYMBOL_DIGITS);
   string out = "", head = (full ? "H|" : "B|") + ids[i] + "|" + frameNames[f] + "|";
   for(int k = 0; k < n; k++)
      out += head + IntegerToString(((long)bars[k].time - (frames[f] == PERIOD_D1 ? 0 : ShiftAt(bars[k].time))) * 1000) + "|" + DoubleToString(bars[k].open, d) + "|"
             + DoubleToString(bars[k].high, d) + "|" + DoubleToString(bars[k].low, d) + "|" + DoubleToString(bars[k].close, d) + "\n";
   return(out);
  }

string Figure(const double v, const MqlCalendarEvent &e)
  {
   if(!MathIsValidNumber(v))
      return("");
   string m = e.multiplier == CALENDAR_MULTIPLIER_THOUSANDS ? "K" : e.multiplier == CALENDAR_MULTIPLIER_MILLIONS ? "M"
              : e.multiplier == CALENDAR_MULTIPLIER_BILLIONS ? "B" : e.multiplier == CALENDAR_MULTIPLIER_TRILLIONS ? "T" : "";
   return(DoubleToString(v, (int)e.digits) + m + (e.unit == CALENDAR_UNIT_PERCENT ? "%" : ""));
  }

//--- MetaTrader's own economic calendar: medium and high impact, from yesterday to a week ahead.
//--- E|id|time|currency|impact|actual|forecast|previous|name, then Z, which means the list is complete
string CalendarLines()
  {
   string list[] = {"USD","EUR","GBP","JPY","CHF","AUD","CAD","NZD"};
   datetime from = TimeTradeServer() - 86400, to = TimeTradeServer() + 7 * 86400;
   string out = "";
   for(int c = 0; c < ArraySize(list); c++)
     {
      MqlCalendarValue v[];
      int n = CalendarValueHistory(v, from, to, NULL, list[c]);
      for(int k = 0; k < n; k++)
        {
         MqlCalendarEvent e;
         if(!CalendarEventById(v[k].event_id, e) || e.type == CALENDAR_TYPE_HOLIDAY
            || (e.importance != CALENDAR_IMPORTANCE_MODERATE && e.importance != CALENDAR_IMPORTANCE_HIGH))
            continue;
         string name = e.name;
         StringReplace(name, "|", "/");
         out += "E|" + IntegerToString((long)v[k].id) + "|" + IntegerToString(((long)v[k].time - ShiftAt(v[k].time)) * 1000) + "|" + list[c] + "|"
                + (e.importance == CALENDAR_IMPORTANCE_HIGH ? "3" : "2") + "|" + Figure(v[k].GetActualValue(), e) + "|"
                + Figure(v[k].GetForecastValue(), e) + "|" + Figure(v[k].GetPreviousValue(), e) + "|" + name + "\n";
        }
     }
   return(out == "" ? "" : out + "Z\n");
  }

//--- American summer time, which this broker's clock follows (checked on 2024-2026): second Sunday of March to first Sunday of November
bool Summer(const datetime t)
  {
   MqlDateTime d;
   TimeToStruct(t, d);
   if(d.mon < 3 || d.mon > 11) return(false);
   if(d.mon > 3 && d.mon < 11) return(true);
   int sunday = d.day - d.day_of_week;             // the last Sunday, today included; 0 or less: none yet this month
   return(d.mon == 3 ? sunday >= 8 : sunday < 1);
  }
//--- what the clock was ahead of UTC at the time of a bar
long ShiftAt(const datetime t)
  {
   return(OffsetSeconds() + ((Summer(t) ? 1 : 0) - (Summer(TimeTradeServer()) ? 1 : 0)) * 3600);
  }

//--- the next piece of the history, or "" while MetaTrader is still downloading it
string DeepLines(bool &last)
  {
   last = false;
   int i = deepAt / DEEP_FRAMES, f = deepAt % DEEP_FRAMES;
   if(deepFrom == 0)
     {
      int n = symbols[i] == "" ? 0 : CopyRates(symbols[i], deepFrames[f], 0, deepWant[f], deep);
      // the count grows while the history is being downloaded: wait until it stops, at most half a minute
      if(symbols[i] != "" && n < deepWant[f] && deepTries < 30 && (n <= 0 || n != deepCount || deepTries < 3))
        {
         deepTries++;
         deepCount = n;
         return("");
        }
      if(n <= 0)
        {
         last = true;
         return("");
        }
     }
   int d = (int)SymbolInfoInteger(symbols[i], SYMBOL_DIGITS), size = ArraySize(deep);
   int to = MathMin(size, deepFrom + DEEP_BARS);
   string out = "", head = "D|" + ids[i] + "|" + deepNames[f] + "|";
   for(int k = deepFrom; k < to; k++)
      out += head + IntegerToString(((long)deep[k].time - (deepFrames[f] == PERIOD_D1 ? 0 : ShiftAt(deep[k].time))) * 1000) + "|"
             + DoubleToString(deep[k].open, d) + "|" + DoubleToString(deep[k].high, d) + "|" + DoubleToString(deep[k].low, d) + "|" + DoubleToString(deep[k].close, d) + "\n";
   if(to >= size)
     {
      last = true;
      out += "Y|" + ids[i] + "|" + deepNames[f] + "\n";
     }
   return(out);
  }
void DeepNext(const bool last)
  {
   deepFrom += DEEP_BARS;
   if(!last)
      return;
   deepFrom = 0;
   deepTries = 0;
   deepCount = -1;
   if(++deepAt >= STUDY * DEEP_FRAMES)
     {
      deepAt = -1;
      deepEnded = TimeLocal();
      ArrayFree(deep);
      Print("AlgoQuant Feed: history uploaded.");
     }
  }

string Lines(const int i, const int bars)
  {
   string s = symbols[i];
   MqlTick tick;
   if(s == "" || !SymbolInfoTick(s, tick) || tick.bid <= 0)
      return("");
   // crypto that this broker isn't trading right now: the website uses its other source, which never closes
   if(IsCrypto(i) && TimeTradeServer() - tick.time > 600)
      return("");
   MqlRates m1[];
   int n = i < CHARTS ? CopyRates(s, PERIOD_M1, 0, bars, m1) : 0;
   if(n <= 0 && i < CHARTS)
      return("");
   int d = (int)SymbolInfoInteger(s, SYMBOL_DIGITS);
   string out = "Q|" + ids[i] + "|" + DoubleToString(tick.bid, d) + "|" + DoubleToString(iClose(s, PERIOD_D1, 1), d) + "|"
                + DoubleToString(iHigh(s, PERIOD_D1, 0), d) + "|" + DoubleToString(iLow(s, PERIOD_D1, 0), d) + "\n";
   long shift = OffsetSeconds();
   for(int k = 0; k < n; k++)
      out += "K|" + ids[i] + "|" + IntegerToString(((long)m1[k].time - shift) * 1000) + "|" + DoubleToString(m1[k].open, d) + "|"
             + DoubleToString(m1[k].high, d) + "|" + DoubleToString(m1[k].low, d) + "|" + DoubleToString(m1[k].close, d) + "\n";
   return(out);
  }

void OnTimer()
  {
   if(pauseUntil != 0 && GetTickCount() < pauseUntil)
      return;
   pauseUntil = 0;
   // no connection to the broker: send nothing, and the website goes back to its other sources
   if(!TerminalInfoInteger(TERMINAL_CONNECTED))
     {
      Note("MetaTrader is not connected to the broker.");
      return;
     }
   string body = "";
   for(int i = 0; i < MARKETS; i++)
      body += Lines(i, needHistory ? HISTORY_BARS : 3);
   if(body == "")
     {
      Note("Waiting for prices...");
      return;
     }
   // the broker's clock changed (summer time): every bar has a new UTC time
   long shift = OffsetSeconds();
   if(shift != lastShift)
      ForgetCharts();
   lastShift = shift;
   // charts and the calendar wait until the website has the live prices
   int took[CHUNKS], count = 0;
   bool calendar = false;
   if(!needHistory)
     {
      for(int step = 0; step < CHARTS * FRAMES && count < CHUNKS; step++)
        {
         int at = nextChart;
         nextChart = (nextChart + 1) % (CHARTS * FRAMES);
         string lines = ChartLines(at / FRAMES, at % FRAMES, !sent[at / FRAMES][at % FRAMES]);
         if(lines == "")
            continue;
         body += lines;
         took[count++] = at;
        }
      if(TimeLocal() - calendarAt >= CALENDAR_SECONDS)
        {
         string events = CalendarLines();
         calendar = events != "";
         body += events;
         // nothing yet (MetaTrader is still loading it): ask again in half a minute
         if(!calendar)
            calendarAt = TimeLocal() - CALENDAR_SECONDS + 30;
        }
     }
   bool deepLast = false, deepSent = false;
   if(!needHistory && deepAt >= 0)
     {
      string piece = DeepLines(deepLast);
      deepSent = piece != "" || deepLast;
      body += piece;
     }
   char data[], answer[];
   string headers;
   int n = StringToCharArray(body, data, 0, WHOLE_ARRAY, CP_UTF8);
   ArrayResize(data, n - 1); // without the closing zero
   ResetLastError();
   int code = WebRequest("POST", SiteUrl + "/api/feed/orbex", "Content-Type: text/plain\r\nX-AQ-Feed-Key: " + FeedKey + "\r\n", 5000, data, answer, headers);
   if(code == 200)
     {
      string reply = CharArrayToString(answer, 0, WHOLE_ARRAY, CP_UTF8);
      needHistory = reply == "HISTORY";
      for(int k = 0; k < count; k++)
         sent[took[k] / FRAMES][took[k] % FRAMES] = true;
      if(calendar)
         calendarAt = TimeLocal();
      if(deepSent)
         DeepNext(deepLast);
      // the website asks for the history; when some of it doesn't exist here, it isn't sent again and again
      if(reply == "DEEP" && deepAt < 0 && (deepEnded == 0 || TimeLocal() - deepEnded > 3600))
         deepAt = 0;
      // the website restarted and lost the charts
      if(reply == "BARS" || needHistory)
         ForgetCharts();
      Note(needHistory ? "Sending history..." : deepAt >= 0 ? "Live. Uploading the price history, " + IntegerToString(100 * deepAt / (STUDY * DEEP_FRAMES)) + "%." : "Live. Sending prices to the website.");
      return;
     }
   needHistory = true;
   pauseUntil = GetTickCount() + 10000;
   int err = GetLastError();
   if(code == -1 && err == 4014) Note("Allow WebRequest for " + SiteUrl + " in Tools > Options > Expert Advisors.");
   else if(code == 401)          Note("The feed key is wrong.");
   else if(code == 403)          Note("The feed is off on the server (MT5_FEED_KEY is not set).");
   else                          Note("No answer from the website (" + IntegerToString(code) + ", error " + IntegerToString(err) + "). Trying again.");
  }
//+------------------------------------------------------------------+
