# Ikawa Ledger

Coffee farmers need a way to see what the washing station recorded when they delivered their cherries, especially if the entry later changes. Ikawa Ledger gives them a printable receipt and a phone-friendly lookup in Kirundi, French, and English.

At our fictional Kibira Hills station, a clerk records a sample delivery at 48 kg. The farmer requests a review from the receipt page. A manager approves 50 kg and records the reason. The same receipt shows both weights and the approver. Staff can also report payment status and share a separate public lot history with buyers.

The Gno realm holds an append-only history of salted commitments. The app checks current and previous entries against that history. Private station records stay in the database, and the station supplies the weights, grades, and payment information.

- [Source repository](https://github.com/Jitimay/ikawa)
- [Live judge demo](https://ikawa-iota.vercel.app)
- [Onyx realm](https://onyx.testnets.gno.land/r/g1mrc97vh3klwgf0pcszmwz44vegyrpa79q0ncyg/ledger)
- [48 kg to 50 kg correction commitment](https://onyx.testnets.gno.land/r/g1mrc97vh3klwgf0pcszmwz44vegyrpa79q0ncyg/ledger:8b03b1a73190688f2b78454633a1bae9)
- Demo video — record the sample workflow after deployment and add the URL.
