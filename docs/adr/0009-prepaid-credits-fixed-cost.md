# Outils IA are paid with prepaid credits at a fixed cost per action

The Outils IA cost Stanzy money on every run, and Users pay with mobile money through SasPay, which has no recurring charge: a monthly subscription would have to be renewed by hand every month.

We decided that every Outil IA is paid with one balance, the Crédits Stanzy, bought in Paquets de crédits. Each Action IA has a fixed Coût en crédits, set in the Tableau de bord and shown before it runs, and it is debited only when the action succeeds; a failed run costs nothing. Every movement is a line in the Registre de crédits and the balance is their sum, so it can be audited and nothing is lost when a debit and a refund race.

We rejected charging by token: a User can't predict or understand it. We rejected a subscription pass for the reason above. The AI cost of an action is a small fraction of its price, so credit costs follow what the result is worth to the User, not what the model costs; the model cost only sets a floor, and limits on imported files (compressed under 10 Mo, at most 20 pages) keep any one action from crossing the model's higher price tier. Prices and credit costs live only in the Tableau de bord, never in the code or in GitHub.
