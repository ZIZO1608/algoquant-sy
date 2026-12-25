//+------------------------------------------------------------------+
//| AlgoQuant Feed                                                   |
//| Sends this broker's live prices to the AlgoQuant website.        |
//|                                                                  |
//| It only reads prices. It has no code that opens, changes or      |
//| closes a trade, and sends nothing about the account.             |
//|                                                                  |
//| Setup: Tools > Options > Expert Advisors > Allow WebRequest for  |
//|        https://trading.algoquant-sy.com                          |
//|        then drop this on ONE chart and paste the feed key.       |
//+------------------------------------------------------------------+
#property copyright "AlgoQuant"
#property version   "1.00"
#property strict

input string FeedKey     = "";                                  // Feed key (MT5_FEED_KEY on the server)
input string SiteUrl     = "https://trading.algoquant-sy.com";  // Website
input string SymbolNames = "";                                  // Only if one is not found, e.g. USOIL=WTI.,US30=DJ30.

#define HISTORY_BARS 120
#define MARKETS 9

string ids[MARKETS]   = {"XAUUSD","XAGUSD","EURUSD","GBPUSD","USDJPY","USOIL","US500","NAS100","US30"};
string names[MARKETS] = {"XAUUSD,GOLD","XAGUSD,SILVER","EURUSD","GBPUSD","USDJPY",
                         "USOIL,WTI,XTIUSD,USOUSD,CRUDE","US500,SPX500,SP500,USA500","NAS100,USTEC,US100,NDX100,USA100","US30,DJ30,WS30,DJI30,USA30"};
string symbols[MARKETS];
bool   needHistory = true;
string found = "", lastNote = "";
uint   pauseUntil = 0;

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

string Lines(const int i, const int bars)
  {
   string s = symbols[i];
   MqlTick tick;
   if(s == "" || !SymbolInfoTick(s, tick) || tick.bid <= 0)
      return("");
   MqlRates m1[];
   int n = CopyRates(s, PERIOD_M1, 0, bars, m1);
   if(n <= 0)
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
   char data[], answer[];
   string headers;
   int n = StringToCharArray(body, data, 0, WHOLE_ARRAY, CP_UTF8);
   ArrayResize(data, n - 1); // without the closing zero
   ResetLastError();
   int code = WebRequest("POST", SiteUrl + "/api/feed/orbex", "Content-Type: text/plain\r\nX-AQ-Feed-Key: " + FeedKey + "\r\n", 5000, data, answer, headers);
   if(code == 200)
     {
      needHistory = CharArrayToString(answer, 0, WHOLE_ARRAY, CP_UTF8) == "HISTORY";
      Note(needHistory ? "Sending history..." : "Live. Sending prices to the website.");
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
