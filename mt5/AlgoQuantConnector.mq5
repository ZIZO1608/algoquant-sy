//+------------------------------------------------------------------+
//| AlgoQuant Connector                                              |
//| Opens the opportunities you accept on trading.algoquant-sy.com   |
//| on this account, with your own risk limits.                      |
//|                                                                  |
//| It never sends your password (it can't read it). It sends:       |
//| account number, server, demo or real, balance, equity, currency. |
//|                                                                  |
//| Setup: Tools > Options > Expert Advisors > Allow WebRequest for  |
//|        https://trading.algoquant-sy.com                          |
//|        then drop this on any chart and paste your link key.      |
//+------------------------------------------------------------------+
#property copyright "AlgoQuant"
#property version   "1.00"
#property strict

#include <Trade/Trade.mqh>

input string LinkKey       = "";                                  // Link key from the website
input string SiteUrl       = "https://trading.algoquant-sy.com";  // Website
input bool   AllowReal     = false;                               // Allow real accounts (keep false while testing)
input string SymbolSuffix  = "";                                  // Symbol ending at your broker, e.g. .m or -pro
input double MaxLot        = 1.0;                                 // Never open more than this many lots
input int    MaxSpreadPct  = 20;                                  // Skip if the spread is over this % of the stop distance
input long   Magic         = 20261220;                            // Number that marks our trades

#define VERSION "1.00"
#define EVERY_SECONDS 5

CTrade trade;
int    maxOpen = 3;
string lastNote = "";

//+------------------------------------------------------------------+
int OnInit()
  {
   if(StringFind(LinkKey, "AQ-") != 0)
     {
      Alert("AlgoQuant: paste your link key from the website in the Inputs tab.");
      return(INIT_PARAMETERS_INCORRECT);
     }
   if(!IsDemo() && !AllowReal)
     {
      Alert("AlgoQuant: this is a real account. Try a demo first, or set AllowReal to true.");
      return(INIT_FAILED);
     }
   trade.SetExpertMagicNumber(Magic);
   trade.SetDeviationInPoints(30);
   EventSetTimer(EVERY_SECONDS);
   Note("Connecting...");
   return(INIT_SUCCEEDED);
  }

void OnDeinit(const int reason)
  {
   EventKillTimer();
   Comment("");
  }

void OnTimer() { Sync(); }
void OnTick()  { }

//+------------------------------------------------------------------+
bool IsDemo() { return(AccountInfoInteger(ACCOUNT_TRADE_MODE) != ACCOUNT_TRADE_MODE_REAL); }

void Note(const string text)
  {
   if(text != lastNote)
      Print("AlgoQuant: ", text);
   lastNote = text;
   Comment("AlgoQuant Connector ", VERSION, "\n", text);
  }

//--- sends key=value lines, returns the answer, or "" when it failed
string Post(const string path, const string body)
  {
   char data[], answer[];
   string headers;
   int n = StringToCharArray(body, data, 0, WHOLE_ARRAY, CP_UTF8);
   if(n > 0)
      ArrayResize(data, n - 1); // without the closing zero
   ResetLastError();
   int code = WebRequest("POST", SiteUrl + path, "Content-Type: text/plain\r\nX-AQ-Key: " + LinkKey + "\r\n", 8000, data, answer, headers);
   if(code == -1)
     {
      int err = GetLastError();
      Note(err == 4014 ? "Allow WebRequest for " + SiteUrl + " in Tools > Options > Expert Advisors." : "No connection to the website (error " + IntegerToString(err) + ").");
      return("");
     }
   string text = CharArrayToString(answer, 0, WHOLE_ARRAY, CP_UTF8);
   if(code != 200)
     {
      if(StringFind(text, "ERR key") == 0)          Note("The link key isn't valid any more. Make a new one on the website.");
      else if(StringFind(text, "ERR account") == 0) Note("This key belongs to another account number.");
      else if(StringFind(text, "ERR off") == 0)     Note("The MetaTrader link is switched off on the website.");
      else                                          Note("The website answered " + IntegerToString(code) + ".");
      return("");
     }
   return(text);
  }

string AccountLine() { return("account=" + IntegerToString(AccountInfoInteger(ACCOUNT_LOGIN)) + "\n"); }

void Sync()
  {
   string body = AccountLine()
                 + "server="   + AccountInfoString(ACCOUNT_SERVER) + "\n"
                 + "demo="     + (IsDemo() ? "1" : "0") + "\n"
                 + "balance="  + DoubleToString(AccountInfoDouble(ACCOUNT_BALANCE), 2) + "\n"
                 + "equity="   + DoubleToString(AccountInfoDouble(ACCOUNT_EQUITY), 2) + "\n"
                 + "currency=" + AccountInfoString(ACCOUNT_CURRENCY) + "\n"
                 + "version="  + VERSION;
   string text = Post("/api/ea/sync", body);
   if(text == "")
      return;
   string lines[];
   int n = StringSplit(text, '\n', lines);
   for(int i = 0; i < n; i++)
     {
      string f[];
      int k = StringSplit(lines[i], '|', f);
      if(k >= 2 && f[0] == "OK")
         maxOpen = (int)StringToInteger(f[1]);
      if(k >= 7 && f[0] == "ORDER")
         Execute(f[1], f[2], f[3] == "BUY", StringToDouble(f[4]), StringToDouble(f[5]), StringToDouble(f[6]));
     }
   Note("Connected. " + (IsDemo() ? "Demo" : "Real") + " account " + IntegerToString(AccountInfoInteger(ACCOUNT_LOGIN)) + ". Waiting for the opportunities you accept.");
  }

void Report(const string id, const bool ok, const ulong ticket, const double price, const string message)
  {
   Post("/api/ea/report", AccountLine() + "order=" + id + "\nstatus=" + (ok ? "filled" : "rejected")
        + "\nticket=" + IntegerToString((long)ticket) + "\nprice=" + DoubleToString(price, 5) + "\nmessage=" + message);
   Print("AlgoQuant: order ", id, ok ? " opened. " : " not opened. ", message);
  }

//--- our trades carry the order's number in their comment, so an answer that got lost never opens a second trade
bool AlreadyOpened(const string id, ulong &ticket, double &price)
  {
   string tag = "AQ#" + id;
   for(int i = PositionsTotal() - 1; i >= 0; i--)
     {
      ulong t = PositionGetTicket(i);
      if(t > 0 && PositionGetInteger(POSITION_MAGIC) == Magic && PositionGetString(POSITION_COMMENT) == tag)
        {
         ticket = t;
         price = PositionGetDouble(POSITION_PRICE_OPEN);
         return(true);
        }
     }
   if(HistorySelect(TimeCurrent() - 86400, TimeCurrent() + 3600))
      for(int j = HistoryDealsTotal() - 1; j >= 0; j--)
        {
         ulong d = HistoryDealGetTicket(j);
         if(d > 0 && HistoryDealGetInteger(d, DEAL_MAGIC) == Magic && HistoryDealGetString(d, DEAL_COMMENT) == tag)
           {
            ticket = d;
            price = HistoryDealGetDouble(d, DEAL_PRICE);
            return(true);
           }
        }
   return(false);
  }

int OurOpen()
  {
   int n = 0;
   for(int i = PositionsTotal() - 1; i >= 0; i--)
      if(PositionGetTicket(i) > 0 && PositionGetInteger(POSITION_MAGIC) == Magic)
         n++;
   return(n);
  }

//--- the website's names next to the names brokers use
string FindSymbol(const string id)
  {
   string names = id;
   if(id == "USOIL")  names += ",WTI,USOUSD,XTIUSD,CRUDE";
   if(id == "US500")  names += ",SPX500,SP500,US500Cash";
   if(id == "NAS100") names += ",USTEC,US100,NDX100";
   if(id == "US30")   names += ",DJ30,WS30,DJI30";
   string list[];
   int n = StringSplit(names, ',', list);
   for(int i = 0; i < n; i++)
     {
      if(SymbolSelect(list[i] + SymbolSuffix, true)) return(list[i] + SymbolSuffix);
      if(SymbolSelect(list[i], true))                return(list[i]);
     }
   return("");
  }

//--- lots so that the stop costs riskPct of the balance; 0 when even the smallest lot costs more
double LotsFor(const string s, const bool buy, const double price, const double stop, const double riskPct)
  {
   double lossPerLot = 0;
   if(!OrderCalcProfit(buy ? ORDER_TYPE_BUY : ORDER_TYPE_SELL, s, 1.0, price, stop, lossPerLot) || lossPerLot >= 0)
      return(0);
   double step = SymbolInfoDouble(s, SYMBOL_VOLUME_STEP);
   if(step <= 0)
      return(0);
   double lots = AccountInfoDouble(ACCOUNT_BALANCE) * riskPct / 100.0 / MathAbs(lossPerLot);
   lots = MathMin(lots, MathMin(MaxLot, SymbolInfoDouble(s, SYMBOL_VOLUME_MAX)));
   lots = MathFloor(lots / step + 1e-9) * step;
   return(lots < SymbolInfoDouble(s, SYMBOL_VOLUME_MIN) ? 0 : NormalizeDouble(lots, 2));
  }

void Execute(const string id, const string name, const bool buy, const double stopPct, const double targetPct, const double riskPct)
  {
   ulong ticket = 0;
   double price = 0;
   if(AlreadyOpened(id, ticket, price))        { Report(id, true, ticket, price, "Already open"); return; }
   if(!IsDemo() && !AllowReal)                 { Report(id, false, 0, 0, "Real accounts are not allowed in the connector settings"); return; }
   if(!TerminalInfoInteger(TERMINAL_TRADE_ALLOWED) || !MQLInfoInteger(MQL_TRADE_ALLOWED))
                                               { Report(id, false, 0, 0, "Algo Trading is off in MetaTrader"); return; }
   if(stopPct <= 0 || targetPct <= 0 || riskPct <= 0 || riskPct > 2)
                                               { Report(id, false, 0, 0, "Order values are not valid"); return; }
   if(OurOpen() >= maxOpen)                    { Report(id, false, 0, 0, "You already have the maximum number of open trades"); return; }
   string s = FindSymbol(name);
   if(s == "")                                 { Report(id, false, 0, 0, name + " was not found at your broker"); return; }
   MqlTick tick;
   if(!SymbolInfoTick(s, tick) || tick.ask <= 0 || tick.bid <= 0)
                                               { Report(id, false, 0, 0, "No price for " + s); return; }
   price = buy ? tick.ask : tick.bid;
   int digits = (int)SymbolInfoInteger(s, SYMBOL_DIGITS);
   double dist = price * stopPct / 100.0;
   if((tick.ask - tick.bid) * 100.0 > dist * MaxSpreadPct)
                                               { Report(id, false, 0, 0, "The spread is too wide right now"); return; }
   double minDist = SymbolInfoInteger(s, SYMBOL_TRADE_STOPS_LEVEL) * SymbolInfoDouble(s, SYMBOL_POINT);
   if(dist < minDist)                          { Report(id, false, 0, 0, "The stop is closer than your broker allows"); return; }
   double sl = NormalizeDouble(buy ? price - dist : price + dist, digits);
   double tp = NormalizeDouble(buy ? price * (1 + targetPct / 100.0) : price * (1 - targetPct / 100.0), digits);
   double lots = LotsFor(s, buy, price, sl, riskPct);
   if(lots <= 0)                               { Report(id, false, 0, 0, "The smallest lot would risk more than your limit"); return; }

   trade.SetTypeFillingBySymbol(s);
   bool sent = buy ? trade.Buy(lots, s, 0, sl, tp, "AQ#" + id) : trade.Sell(lots, s, 0, sl, tp, "AQ#" + id);
   uint code = trade.ResultRetcode();
   if(sent && (code == TRADE_RETCODE_DONE || code == TRADE_RETCODE_DONE_PARTIAL))
      Report(id, true, trade.ResultOrder(), trade.ResultPrice(), DoubleToString(lots, 2) + " lots");
   else
      Report(id, false, 0, 0, trade.ResultRetcodeDescription());
  }
//+------------------------------------------------------------------+
