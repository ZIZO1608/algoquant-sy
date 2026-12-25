//+------------------------------------------------------------------+
//| AlgoQuantLicence.mqh                                             |
//| Keeps this bot on the customer's own account at an allowed       |
//| broker. Works in MQL5 and MQL4.                                  |
//|                                                                  |
//| Made for bot number __BOT__. It holds that bot's secret:         |
//| never publish this file, and never send customers source code.   |
//|                                                                  |
//| How to add it                                                    |
//| 1. Put this file next to the bot's .mq5 / .mq4 file.             |
//| 2. At the top of the bot:   #include "AlgoQuantLicence.mqh"      |
//| 3. In OnInit, first line:   if(!AQ_Start()) return(INIT_FAILED); |
//| 4. Before every NEW trade:  if(!AQ_Allowed()) return;            |
//|    Leave the code that manages and closes open trades without    |
//|    it, so a customer is never stuck with a trade nobody watches. |
//| 5. Compile, and upload only the .ex5 / .ex4 for customers.       |
//|                                                                  |
//| The customer allows the website once in MetaTrader:              |
//| Tools > Options > Expert Advisors > Allow WebRequest for         |
//| __SITE__                                                         |
//+------------------------------------------------------------------+
#ifndef ALGOQUANT_LICENCE
#define ALGOQUANT_LICENCE

#define AQ_BOT      "__BOT__"
#define AQ_SECRET   "__SECRET__"
#define AQ_BROKERS  "__BROKERS__"
#define AQ_SITE     "__SITE__"
#define AQ_ASK_MS   21600000  // ask again after 6 hours
#define AQ_RETRY_MS 60000     // after a failed try, wait a minute

ulong  aq_yes_from = 0, aq_yes_ms = 0, aq_asked = 0;
bool   aq_yes = false, aq_refused = false, aq_tried = false;
string aq_note = "";

//--- milliseconds since the computer started
ulong AQ_Tick()
  {
#ifdef __MQL4__
   return((ulong)GetTickCount());
#else
   return(GetTickCount64());
#endif
  }

void AQ_Say(const string text)
  {
   if(text != aq_note)
      Print("AlgoQuant: ", text);
   aq_note = text;
  }

//--- is this account at an allowed broker?
bool AQ_BrokerOk()
  {
   string where = AccountInfoString(ACCOUNT_SERVER) + " " + AccountInfoString(ACCOUNT_COMPANY);
   StringToLower(where);
   string list[];
   int n = StringSplit(AQ_BROKERS, ',', list);
   for(int i = 0; i < n; i++)
      if(StringLen(list[i]) > 0 && StringFind(where, list[i]) >= 0)
         return(true);
   return(false);
  }

string AQ_Sha256(const string text)
  {
   uchar data[], key[], hash[];
   StringToCharArray(text, data, 0, StringLen(text), CP_UTF8);
   if(CryptEncode(CRYPT_HASH_SHA256, data, key, hash) <= 0)
      return("");
   string out = "";
   for(int i = 0; i < ArraySize(hash); i++)
      out += StringFormat("%02x", hash[i]);
   return(out);
  }

//--- asks the website. true: a clear answer came (yes or no)
bool AQ_Ask()
  {
   aq_tried = true;
   aq_asked = AQ_Tick();
   string login = IntegerToString((long)AccountInfoInteger(ACCOUNT_LOGIN));
   string nonce = StringFormat("%d-%d-%d-%d", (int)TimeLocal(), (int)(AQ_Tick() % 1000000000), MathRand(), MathRand());
   string body = "bot=" + AQ_BOT + "\nlogin=" + login + "\nserver=" + AccountInfoString(ACCOUNT_SERVER) +
                 "\ncompany=" + AccountInfoString(ACCOUNT_COMPANY) +
                 "\ndemo=" + (AccountInfoInteger(ACCOUNT_TRADE_MODE) == ACCOUNT_TRADE_MODE_DEMO ? "1" : "0") + "\nnonce=" + nonce;
   char data[], result[];
   string headers = "";
   StringToCharArray(body, data, 0, WHOLE_ARRAY, CP_UTF8);
   if(ArraySize(data) > 0)
      ArrayResize(data, ArraySize(data) - 1); // without the closing zero
   ResetLastError();
   int code = WebRequest("POST", AQ_SITE + "/api/ea/licence", "Content-Type: text/plain\r\n", 5000, data, result, headers);
   if(code == -1)
     {
      AQ_Say("can't reach the website (error " + IntegerToString(GetLastError()) + "). In Tools > Options > Expert Advisors allow WebRequest for " + AQ_SITE);
      return(false);
     }
   string part[];
   string answer = CharArrayToString(result, 0, WHOLE_ARRAY, CP_UTF8);
   int n = StringSplit(answer, '|', part);
   if(code == 200 && n == 3 && part[0] == "OK")
     {
      string right = AQ_Sha256(AQ_SECRET + AQ_Sha256(AQ_SECRET + "OK|" + AQ_BOT + "|" + login + "|" + part[1] + "|" + nonce));
      if(right != "" && part[2] == right)
        {
         aq_yes = true;
         aq_refused = false;
         aq_yes_from = AQ_Tick();
         aq_yes_ms = (ulong)StringToInteger(part[1]) * 1000;
         AQ_Say("licence confirmed for account " + login);
         return(true);
        }
      AQ_Say("the answer was not from the AlgoQuant website.");
      return(false);
     }
   if(code == 200 && n == 2 && part[0] == "NO" && part[1] != "busy")
     {
      aq_yes = false;
      aq_refused = true;
      if(part[1] == "broker")
         AQ_Say("this bot works only on an Orbex account.");
      else if(part[1] == "account")
         AQ_Say("add account number " + login + " to this bot on " + AQ_SITE + "/account");
      else if(part[1] == "ended")
         AQ_Say("your access to this bot has ended. Contact AlgoQuant.");
      else
         AQ_Say("licence refused (" + part[1] + ").");
      return(true);
     }
   AQ_Say("the website is busy, trying again in a minute.");
   return(false);
  }

//--- may the bot open a NEW trade now?
bool AQ_Allowed()
  {
   if(!AQ_BrokerOk())
     {
      AQ_Say("this bot works only on an Orbex account.");
      return(false);
     }
   // the strategy tester can't use the internet: the broker check above is enough there
   if(MQLInfoInteger(MQL_TESTER) != 0)
      return(true);
   ulong t = AQ_Tick();
   if(aq_yes && t - aq_yes_from >= aq_yes_ms)
      aq_yes = false;
   // the last try was a yes: rest for hours. It failed or was a no: try again in a minute
   ulong wait = (aq_yes && aq_yes_from >= aq_asked) ? AQ_ASK_MS : AQ_RETRY_MS;
   if(!aq_tried || t - aq_asked >= wait)
      AQ_Ask();
   return(aq_yes);
  }

//--- call it first in OnInit. false only when the bot has no business on this account at all
bool AQ_Start()
  {
   if(!AQ_BrokerOk())
     {
      Alert("AlgoQuant: this bot works only on an Orbex account.");
      return(false);
     }
   if(!AQ_Allowed())
      Alert("AlgoQuant: ", aq_note);
   // refused or not reached: the bot stays on the chart, opens nothing new, and keeps asking
   return(true);
  }

#endif
