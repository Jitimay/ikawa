# Ikawa Ledger

Ikawa Ledger gives coffee farmers a receipt they can keep on paper or open on a phone. A correction adds a new entry to the same receipt, so a farmer can see the original weight, the new weight, and who approved the change.

The starter station, **Kibira Hills**, and its records are fictional. Kirundi is the default language. French and English are available in the header. **All Kirundi copy is provisional**, especially the terms for receipt, coffee grade, dispute, payment status, and lot processing. Have a fluent Kirundi speaker and a washing-station worker review it before field use.

## Run the demo

Open the [live judge demo](https://ikawa-iota.vercel.app) and select **Try Ikawa** to create an Onyx-backed sample workspace. The browser test issued a 48 kg receipt and corrected it to 50 kg. [View the correction commitment on Onyx](https://onyx.testnets.gno.land/r/g1mrc97vh3klwgf0pcszmwz44vegyrpa79q0ncyg/ledger:8b03b1a73190688f2b78454633a1bae9).

Use Node.js 24 or later.

```sh
npm ci
npm run dev
```

Open [localhost:3000](http://localhost:3000). Choose **Try Ikawa**, then **Record sample 48 kg**. Each demo start creates a separate sample station workspace. Clerk and manager roles are available inside that workspace. Use the **Print receipt** button to print or save the receipt, and the **Check a receipt** link beneath it to open the farmer view in another tab. The [demo script](DEMO.md) covers the full sequence.

The default app keeps sample data in `.data/ikawa.sqlite` and displays **Local simulated ledger**. For a physical phone, bind Next to your LAN interface and set `IKAWA_ORIGIN` to the reachable URL before starting. Paper receipts carry the delivery details and a lookup code that a station clerk can use to retrieve a current copy.

### Prove the local Gno workflow

Install the [official Gno toolchain](https://docs.gno.land/builders/install/) and make its binaries available on `PATH`. The local workflow was built with Gno v1.8.1. If the tools request a root, clone the matching Gno source and set `GNOROOT` to that checkout.

```sh
export GNO_HOME="$PWD/.data/gno"
mkdir -p "$GNO_HOME"
gnokey add -home "$GNO_HOME" ikawa-local
gnokey list -home "$GNO_HOME"
gnodev local -root "$GNOROOT" -home "$GNO_HOME" -add-account ikawa-local=1000000000ugnot -no-watch realm/proof
```

In another terminal, set the same `GNO_HOME`, then write and read a minimal proof event.

```sh
gnokey maketx call -home "$GNO_HOME" -remote http://127.0.0.1:26657 -chainid dev \
  -gas-wanted 3500000 -gas-fee 3500000ugnot \
  -pkgpath gno.land/r/ikawa/proof -func Write -args sample-event ikawa-local
gnokey query -remote http://127.0.0.1:26657 -data 'gno.land/r/ikawa/proof.Read()' vm/qeval
```

The query should return `("sample-event" string)`.

### Run the app on a local Gno chain

Stop the proof node. From the repo root, replace the address with the one printed by `gnokey list`. Use a new staging directory for each staged copy.

```sh
export GNO_REALM=gno.land/r/ikawa/ledger
export GNO_CHAIN_ID=dev
export GNO_RPC=http://127.0.0.1:26657
export GNO_SIGNER=ikawa-local
export GNO_HOME="$PWD/.data/gno"
export GNO_PUBLISHER=g1_REPLACE_WITH_LOCAL_ADDRESS
./scripts/stage-realm.sh "$GNO_PUBLISHER" "$GNO_REALM" .data/ledger-local
gnodev local -root "$GNOROOT" -home "$GNO_HOME" -add-account ikawa-local=1000000000ugnot -no-watch .data/ledger-local
```

In the app terminal, set those same values. Authorize the local signer and start Next. Enter the signer password privately in the app environment as `GNO_PASSWORD`.

```sh
gnokey maketx call -home "$GNO_HOME" -remote "$GNO_RPC" -chainid "$GNO_CHAIN_ID" \
  -gas-wanted 3500000 -gas-fee 3500000ugnot \
  -pkgpath "$GNO_REALM" -func SetSigner -args "$GNO_PUBLISHER" "$GNO_SIGNER"
read -rs -p 'Local signing password: ' GNO_PASSWORD
export GNO_PASSWORD
export IKAWA_MODE=local-gno IKAWA_SQLITE=.data/local-gno.sqlite
npm run dev
```

The app displays **Local Gno chain**. A receipt displays **Verified on Gno** after the local realm returns matching commitments. Start a fresh sample workspace after resetting the in-memory devnet.

## Host a simulated demo on Vercel

Use this configuration to host a sample deployment with simulated verification. It uses Supabase for persistent receipts and displays **Online simulated ledger**. Apply both migrations under [supabase/migrations](supabase/migrations) to a dedicated Supabase project. Set these Vercel production environment variables:

| Variable | Value |
| --- | --- |
| `IKAWA_MODE` | `hosted-demo` |
| `IKAWA_ORIGIN` | Optional override for the public HTTPS origin used by receipt and lot QR codes. Defaults to the Vercel production domain. |
| `SUPABASE_URL` | The dedicated Supabase project URL |
| `SUPABASE_SERVICE_ROLE_KEY` | The Supabase service-role key, stored as a server-side secret |

Browser visitors can select **Try Ikawa** to receive an isolated sample workspace. The Onyx-backed configuration follows the testnet instructions below.

## Testnet deployment

The [Ikawa Ledger realm on Onyx](https://onyx.testnets.gno.land/r/g1mrc97vh3klwgf0pcszmwz44vegyrpa79q0ncyg/ledger) has accepted a signed test commitment. The [signed test commitment](https://onyx.testnets.gno.land/r/g1mrc97vh3klwgf0pcszmwz44vegyrpa79q0ncyg/ledger:0406b14bb605b63b455e174e713e9410) is readable in the public explorer.

The organizer requires a working Gno.land testnet deployment. Official Gno documentation and the Onyx RPC identify the current network as **Onyx**, chain ID `onyx-1`. The DoraHacks event page did not load during verification. Confirm the current organizer rules and video limit before submitting. [Organizer listing](https://www.eventbrite.com/e/gnome-tavern-hackathon-gnoland-tickets-2005249519292) · [DoraHacks event](https://dorahacks.io/hackathon/gnome-tavern/detail) · [Gno networks](https://docs.gno.land/resources/gnoland-networks/)

1. Create testnet-only publisher and signer keys with `gnokey add ikawa-publisher` and `gnokey add ikawa-signer`. Fund their addresses with test tokens at the [official faucet](https://faucet.gno.land/). Keep the publisher off the app host. The signer is the only wallet the app uses.
2. Stage and publish into the publisher's address namespace. Replace both addresses with their actual values.

   ```sh
   mkdir -p .data
   export GNO_CHAIN_ID=onyx-1
   export GNO_RPC=https://rpc.onyx.testnets.gno.land:443
   export GNO_PUBLISHER=g1_REPLACE_WITH_PUBLISHER_ADDRESS
   export GNO_SIGNER_ADDRESS=g1_REPLACE_WITH_SIGNER_ADDRESS
   export GNO_REALM="gno.land/r/$GNO_PUBLISHER/ledger"
   gnokey query -remote "$GNO_RPC" "bank/balances/$GNO_PUBLISHER"
   gnokey query -remote "$GNO_RPC" "bank/balances/$GNO_SIGNER_ADDRESS"
   ./scripts/stage-realm.sh "$GNO_PUBLISHER" "$GNO_REALM" .data/ledger-onyx
   gnokey maketx addpkg -remote "$GNO_RPC" -chainid "$GNO_CHAIN_ID" \
     -pkgpath "$GNO_REALM" -pkgdir .data/ledger-onyx \
     -gas-wanted 7000000 -gas-fee 10000ugnot ikawa-publisher
   gnokey maketx call -remote "$GNO_RPC" -chainid "$GNO_CHAIN_ID" \
     -pkgpath "$GNO_REALM" -func SetSigner -args "$GNO_SIGNER_ADDRESS" \
     -gas-wanted 6000000 -gas-fee 10000ugnot ikawa-publisher
   ```

   Use the fee and gas reported by simulation if the tested network requires different values. The realm URL after deployment is `https://onyx.testnets.gno.land/r/<publisher-address>/ledger`.

3. In a dedicated Supabase project, run `supabase link --project-ref <project-ref>` and `supabase db push`. Create clerk and manager users through the Auth dashboard, disable public signups, then populate memberships using [station.sql](supabase/station.sql). For a standalone hackathon demo you can enable isolated sample sessions with `IKAWA_ALLOW_SAMPLE=1`.
4. Copy [.env.example](.env.example) on the server and set `IKAWA_MODE=testnet`, the Supabase settings, the deployed realm and RPC, `GNO_SIGNER=ikawa-signer`, and its password. Install `gnokey` on the app host and configure its keybase with `GNO_HOME`. Use a protected runtime environment or secret manager. Keep the keybase and secrets out of build inputs and source control.
5. For Vercel, set these variables on the Production environment. Store `GNO_PASSWORD` and `GNO_SIGNER_ARMOR_BASE64` as sensitive values. Export only the dedicated testnet signer with `gnokey export` and use the same password for the export and for `GNO_PASSWORD`. Base64-encode the encrypted export before setting the environment variable. The Vercel build installs the pinned, checksum-verified CLI, and the server imports the signing key into its private temporary filesystem. Set `IKAWA_ALLOW_SAMPLE=1` for judges. Existing simulated sample receipts stay readable with their simulation label. Select **Try Ikawa** again for a new Onyx-backed sample workspace.

   On a persistent Node host behind an HTTPS reverse proxy, set `IKAWA_ORIGIN` to the public origin. Run `npm ci && npm run build`, then `npm run start -- --hostname 127.0.0.1 --port 3000`. For per-IP rate limiting, configure an IP header that the proxy sets and overwrites, then set `IKAWA_CLIENT_IP_HEADER` to its name. By default the app uses a shared rate bucket. Turn off request-body and cookie logging at the proxy.
6. Run the [demo](DEMO.md) against the deployed URL. Verify the original and correction on the same receipt and load the public lot in a separate browser profile. Capture the public app and realm URLs for the submission.

## Roles and data

- **Farmer.** A random 128-bit receipt code grants access to that receipt and its review form. QR codes put the capability in the URL fragment. The browser clears the fragment, submits the code in a POST, and stores it in an HTTP-only cookie. Receipt pages use no external analytics or image services. The app uses the code hash for lookup and keeps the printable code in private station storage for reprints.
- **Clerk.** Records deliveries, prints receipts, records reported payment status, and creates lots and milestones. Supabase Auth membership selects the station. Staff server actions scope each mutation to that station. RLS lets users see only their own membership and reserves station aggregates for the server's service role.
- **Manager.** Can also review disputes and approve a corrected date, grade, or weight, or record a rejection reason. Ask managers to keep farmer identities and other private information out of the reason, which is shown on the receipt.
- **Buyer.** A separate lot identifier opens a page with the station, lot reference, processing milestones, and verification status. The page never renders delivery records, membership lists, or payment details.

Each station is a versioned JSONB aggregate. It stores stable random record and event IDs, integer grams, receipt timelines, private review notes, approval audit details, and lot memberships. Compare-and-swap writes commit the station change and pending event together. Issue forms have their own request IDs. Resolving an already-closed dispute reuses the stored outcome, and lot membership is checked in the same atomic update. The model targets a small washing station and serialized station-level writes. Larger datasets would benefit from normalized tables and indexed capability/member lookups.

The realm restricts append calls to a configured direct signer and checks event IDs and predecessor links. It stores event kind, random event and record IDs, predecessor and digest. The server commits each payload with SHA-256 over a fixed-order JSON array starting with `ikawa/v1` and including a 256-bit random nonce. [Commitment code](lib/model.ts)

After a database write, reconciliation first reads the event from Gno. If absent, it submits the stable event ID and reads again. A station clerk can use **Retry verification** from the receipt or lot page after an interruption. If Gno already accepted the event, reconciliation records the existing result. The verifier rehashes the payload, reads its Gno commitment, and checks the realm head for the full history. A conflict fails verification. Pending writes remain visible with a pending indicator. An unreachable RPC displays an unavailable status.

The Gno signer is a shared station service identity. The clerk or manager display name comes from the app's authenticated staff context and is committed as part of the private event payload. Gno helps check that the recorded entry matches the committed history. The station supplies the underlying weight, grade, and payment information. The paid label specifically says **Reported paid by the station**. The app accepts no payments.

## Checks

```sh
npm run lint
npm run typecheck
npm test
npm run build
(cd realm/ledger && gno test -root-dir "$GNOROOT" .)
```

With the environment from the local Gno setup loaded, run `node scripts/check-local-gno.mts` for a signed write, interruption recovery, and tamper check. To run the browser smoke test, start ChromeDriver on localhost port 9515, install Chromium, `pdftotext`, and `zbarimg`, start the app, and run `python3 scripts/browser-smoke.py`. For a Gno-backed run use `IKAWA_EXPECT_VERIFIED='Verified on Gno' python3 scripts/browser-smoke.py`.

## Submission materials

- [Demo script and walkthrough](DEMO.md)
- [DoraHacks submission draft](SUBMISSION.md)
