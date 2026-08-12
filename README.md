# Minimal Voting dApp Frontend

Browser interface for the `CampusVoting` smart contract built in Assignment 2.
Connects to MetaMask, reads candidate/voting state, submits votes as
transactions, and exposes admin-only controls when the connected account is
the contract admin.

## Repository structure

```
assignment-3/
├── src/
│   ├── index.html
│   ├── style.css
│   ├── app.js
│   ├── config.js
├── abi/
│   └── CampusVoting.json       
├── contract/
│   └── CampusVoting.sol        
├── screenshots/
├── README.md
└── report.pdf
```

## Important: this contract needs a real deployment

Assignment 2 was built and tested against the **Remix VM**, which only
exists inside the Remix browser tab MetaMask (and therefore this
frontend) cannot reach it. Before this app will work you must deploy
`contract/CampusVoting.sol` to a network MetaMask can actually connect to:

- **Sepolia testnet** (recommended get test ETH from a Sepolia faucet), or
- **A local Hardhat node** (`npx hardhat node`, then deploy to it and add
  the local network to MetaMask), or
- **Ganache**.

Deploy via Remix (Injected Provider MetaMask, instead of Remix VM) or via
a Hardhat deploy script from the Assignment 2 project. Either way you need
the resulting **contract address**.

## Contract lifecycle (matches `CampusVoting.sol` exactly)

Unlike a simple open/closed flag, this contract has three states, driven by
two booleans:

| `votingStarted` | `votingEnded` | UI status | What's allowed |
|---|---|---|---|
| `false` | `false` | **Not started** | Admin can add candidates and start voting |
| `true`  | `false` | **Open** | Anyone can vote once; admin can end voting |
| `true`  | `true`  | **Ended** | No more votes; `getWinner()` becomes available |

`startVoting()` requires at least 2 candidates and can only be called once —
voting cannot be restarted after `endVoting()`. `addCandidate()` only works
before voting starts. The frontend mirrors these rules in the UI (disabling
what shouldn't be clicked) and always surfaces the contract's own revert
message if something is attempted out of order.

## Prerequisites

- [MetaMask](https://metamask.io/) browser extension installed.
- `CampusVoting.sol` deployed on a real test network (see above) with your
  account funded with test ETH.
- A local static file server (the app cannot be opened with `file://`
  because it fetches the ABI with `fetch()`).

## Setup

1. **Deploy the contract** as described above and note the deployed
   address. The ABI in `abi/CampusVoting.json` / `src/abi/CampusVoting.json`
   already matches `CampusVoting.sol` as submitted for Assignment 2 — you
   only need to regenerate it if you change the contract source.

2. **Configure the frontend.** Open `src/config.js` and set:
   ```js
   const CONTRACT_ADDRESS = "0xYourDeployedAddress";
   const EXPECTED_CHAIN_ID = 11155111n; // e.g. Sepolia
   const EXPECTED_NETWORK_LABEL = "Sepolia Test Network";
   const EXPLORER_TX_BASE_URL = "https://sepolia.etherscan.io/tx/";
   ```

3. **Serve the `src/` folder.** Any static server works, for example:
   ```bash
   cd src
   npx serve .
   # or
   python3 -m http.server 8080
   ```

4. **Open the app** in a browser with MetaMask installed (e.g.
   `http://localhost:8080`), and switch MetaMask to the same network you
   deployed to.

## Using the app

1. Click **Connect Wallet** and approve the connection in MetaMask.
2. The app shows your shortened account address and current network, and
   flags it if you're on the wrong network.
3. The **Voting information** card shows the contract address, lifecycle
   status (Not started / Open / Ended), total votes cast, the winner once
   voting has ended, and the full candidate list with vote counts. Click
   **Refresh** to reload manually — it also reloads automatically after
   every confirmed transaction.
4. In **Cast your vote**, select a candidate and click **Submit vote**
   (only enabled while status is Open). The transaction hash appears
   immediately; the button stays disabled until the transaction is
   confirmed or fails, and a clear error is shown if you reject it in
   MetaMask or if the contract reverts (already voted, candidate doesn't
   exist, voting not active, etc. — the contract's own revert string is
   shown).
5. If the connected account is the contract's `admin`, an **Administrator
   controls** card appears with forms to add a candidate (before voting
   starts) and to start/end the voting period. Any other account never
   sees this section.
6. Switching accounts or networks in MetaMask is picked up automatically:
   the app re-reads admin status and contract state, or reloads for a
   network change.

## Technical notes

- Built with plain HTML/CSS/JS and [ethers.js v6](https://docs.ethers.org/v6/)
  loaded from a CDN — no build step required.
- Read-only calls (`votingStarted`, `votingEnded`, `totalVotes`,
  `getCandidate`, `getWinner`, ...) go through a `BrowserProvider`;
  state-changing calls (`vote`, `addCandidate`, `startVoting`, `endVoting`)
  go through a `Signer` obtained from the connected account.
- `getCandidate(id)` returns `(id, name, voteCount)` — the frontend
  destructures all three, matching the actual contract signature (not just
  `name`/`voteCount`).
- No private key or seed phrase is stored or hardcoded anywhere in the
  source — all signing happens inside MetaMask.

## AI usage declaration

| | |
|---|---|
| **AI tool used** | *Claude* |
| **Purpose** | *generated the frontend code, advised on Remix deployment and MetaMask setup, helped debug errors during testing* |
| **Student verification** | *all transactions executed personally on Sepolia, results (candidate additions, voting, revert errors, winner determination) confirmed with screenshots and MetaMask activity records* |
