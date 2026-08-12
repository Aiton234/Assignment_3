const els = {
  noMetaMask: document.getElementById("no-metamask"),
  walletDisconnected: document.getElementById("wallet-disconnected"),
  walletConnected: document.getElementById("wallet-connected"),
  connectBtn: document.getElementById("connect-btn"),
  accountAddress: document.getElementById("account-address"),
  networkName: document.getElementById("network-name"),
  networkBadge: document.getElementById("network-badge"),

  refreshBtn: document.getElementById("refresh-btn"),
  contractAddress: document.getElementById("contract-address"),
  statusDot: document.getElementById("status-dot"),
  statusText: document.getElementById("status-text"),
  totalVotes: document.getElementById("total-votes"),
  candidatesList: document.getElementById("candidates-list"),
  winnerBox: document.getElementById("winner-box"),
  winnerText: document.getElementById("winner-text"),

  voteForm: document.getElementById("vote-form"),
  voteOptions: document.getElementById("vote-options"),
  voteBtn: document.getElementById("vote-btn"),
  txPanel: document.getElementById("tx-panel"),
  txHashLink: document.getElementById("tx-hash-link"),
  txStatus: document.getElementById("tx-status"),
  voteError: document.getElementById("vote-error"),
  voteSuccess: document.getElementById("vote-success"),

  adminSection: document.getElementById("admin-section"),
  addCandidateForm: document.getElementById("add-candidate-form"),
  newCandidateName: document.getElementById("new-candidate-name"),
  startVotingBtn: document.getElementById("start-voting-btn"),
  endVotingBtn: document.getElementById("end-voting-btn"),
  adminError: document.getElementById("admin-error"),
  adminSuccess: document.getElementById("admin-success"),
};

let provider = null;    
let signer = null;      
let readContract = null; 
let writeContract = null; 
let currentAccount = null;
let votingAbi = null;

function shortenAddress(addr) {
  if (!addr) return "—";
  return `${addr.slice(0, 6)}...${addr.slice(-4)}`;
}

function show(el) { el.classList.remove("hidden"); }
function hide(el) { el.classList.add("hidden"); }

function clearNotices() {
  hide(els.voteError);
  hide(els.voteSuccess);
}

function clearAdminNotices() {
  hide(els.adminError);
  hide(els.adminSuccess);
}

function showVoteError(message) {
  hide(els.voteSuccess);
  els.voteError.textContent = message;
  show(els.voteError);
}

function showVoteSuccess(message) {
  hide(els.voteError);
  els.voteSuccess.textContent = message;
  show(els.voteSuccess);
}

function showAdminError(message) {
  hide(els.adminSuccess);
  els.adminError.textContent = message;
  show(els.adminError);
}

function showAdminSuccess(message) {
  hide(els.adminError);
  els.adminSuccess.textContent = message;
  show(els.adminSuccess);
}

function describeError(err) {
  if (!err) return "Unknown error.";

  // User rejected the transaction in MetaMask.
  if (err.code === "ACTION_REJECTED" || err.code === 4001) {
    return "Transaction was rejected in the wallet.";
  }

  // Revert reason surfaced by ethers v6 in different shapes depending
  // on the provider/node — check the common locations.
  const revertReason =
    err?.reason ||
    err?.shortMessage ||
    err?.data?.message ||
    err?.error?.message;

  if (revertReason) {
    return `Transaction reverted: ${revertReason}`;
  }

  if (err?.message) {
    return err.message;
  }

  return "Something went wrong while sending the transaction.";
}

function setButtonsPending(pending) {
  els.voteBtn.disabled = pending || !currentAccount;
  els.startVotingBtn.disabled = pending;
  els.endVotingBtn.disabled = pending;
  const addBtn = els.addCandidateForm.querySelector("button");
  if (addBtn) addBtn.disabled = pending;
  els.refreshBtn.disabled = pending || !readContract;
}


async function loadAbi() {
  const res = await fetch(`abi/${ABI_FILE}`);
  if (!res.ok) {
    throw new Error(`Could not load contract ABI from src/abi/${ABI_FILE}`);
  }
  return res.json();
}

async function init() {
  if (typeof window.ethereum === "undefined") {
    show(els.noMetaMask);
    els.connectBtn.disabled = true;
    return;
  }

  try {
    votingAbi = await loadAbi();
  } catch (err) {
    showVoteError(err.message);
    return;
  }

  provider = new ethers.BrowserProvider(window.ethereum);
  readContract = new ethers.Contract(CONTRACT_ADDRESS, votingAbi, provider);
  els.contractAddress.textContent = CONTRACT_ADDRESS;

  els.connectBtn.addEventListener("click", connectWallet);
  els.refreshBtn.addEventListener("click", () => loadContractState());
  els.voteForm.addEventListener("submit", onVoteSubmit);
  els.addCandidateForm.addEventListener("submit", onAddCandidateSubmit);
  els.startVotingBtn.addEventListener("click", onStartVoting);
  els.endVotingBtn.addEventListener("click", onEndVoting);

  // React to the user switching accounts or networks in MetaMask.
  window.ethereum.on("accountsChanged", handleAccountsChanged);
  window.ethereum.on("chainChanged", () => window.location.reload());

  // If the site already has permission (e.g. page refresh), reconnect
  // silently without prompting the user again.
  const accounts = await provider.listAccounts();
  if (accounts.length > 0) {
    await connectWallet();
  } else {
    // Even without a connected account we can still show read-only data.
    await loadContractState();
  }
}


async function connectWallet() {
  clearNotices();
  try {
    const accounts = await window.ethereum.request({ method: "eth_requestAccounts" });
    if (!accounts || accounts.length === 0) {
      showVoteError("No account was authorized in the wallet.");
      return;
    }
    await handleAccountsChanged(accounts);
  } catch (err) {
    showVoteError(describeError(err));
  }
}

async function handleAccountsChanged(accounts) {
  if (!accounts || accounts.length === 0) {
    // Wallet was disconnected / locked.
    currentAccount = null;
    signer = null;
    writeContract = null;
    hide(els.walletConnected);
    show(els.walletDisconnected);
    hide(els.adminSection);
    els.voteBtn.disabled = true;
    return;
  }

  currentAccount = accounts[0];
  signer = await provider.getSigner();
  writeContract = readContract.connect(signer);

  hide(els.walletDisconnected);
  show(els.walletConnected);
  els.accountAddress.textContent = shortenAddress(currentAccount);
  els.accountAddress.title = currentAccount;

  await updateNetworkBadge();
  await loadContractState();
  await checkAdmin();
}

async function updateNetworkBadge() {
  const network = await provider.getNetwork();
  els.networkName.textContent = `${network.name} (chainId ${network.chainId})`;
  show(els.networkBadge);

  if (typeof EXPECTED_CHAIN_ID !== "undefined" && network.chainId !== EXPECTED_CHAIN_ID) {
    els.networkBadge.textContent = `Wrong network — switch to ${EXPECTED_NETWORK_LABEL}`;
    els.networkBadge.className = "network-badge warn";
  } else {
    els.networkBadge.textContent = `Connected: ${EXPECTED_NETWORK_LABEL || network.name}`;
    els.networkBadge.className = "network-badge ok";
  }
}


async function loadContractState() {
  if (!readContract) return;
  setButtonsPending(true);

  try {
    const [started, ended, total, count] = await Promise.all([
      readContract.votingStarted(),
      readContract.votingEnded(),
      readContract.totalVotes(),
      readContract.getCandidatesCount(),
    ]);

    // CampusVoting has three lifecycle states, not a single open/closed flag:
    // not started -> started && !ended (open) -> ended (closed for good).
    const isOpen = started && !ended;
    let statusLabel = "Not started";
    let statusClass = "";
    if (ended) {
      statusLabel = "Ended";
      statusClass = "closed";
    } else if (started) {
      statusLabel = "Open";
      statusClass = "open";
    }
    els.statusText.textContent = statusLabel;
    els.statusDot.className = "status-dot " + statusClass;
    els.totalVotes.textContent = total.toString();

    const candidates = [];
    for (let i = 0; i < Number(count); i++) {
      const [id, name, voteCount] = await readContract.getCandidate(i);
      candidates.push({ id: Number(id), name, voteCount: voteCount.toString() });
    }

    renderCandidates(candidates);
    renderVoteOptions(candidates, isOpen);
    await renderWinner(ended);
  } catch (err) {
    showVoteError(describeError(err));
  } finally {
    setButtonsPending(false);
  }
}

async function renderWinner(ended) {
  if (!ended) {
    hide(els.winnerBox);
    return;
  }
  try {
    const [, winnerName, winnerVoteCount] = await readContract.getWinner();
    els.winnerText.textContent = `${winnerName} — ${winnerVoteCount.toString()} votes`;
    show(els.winnerBox);
  } catch (err) {
    // getWinner() reverts if there are no candidates at all; just hide the box.
    hide(els.winnerBox);
  }
}

function renderCandidates(candidates) {
  if (candidates.length === 0) {
    els.candidatesList.innerHTML = `<p class="muted">No candidates have been added yet.</p>`;
    return;
  }

  els.candidatesList.innerHTML = candidates
    .map(
      (c) => `
      <div class="candidate-row">
        <span class="candidate-name">${escapeHtml(c.name)}</span>
        <span class="candidate-count">${c.voteCount} votes</span>
      </div>`
    )
    .join("");
}

function renderVoteOptions(candidates, isOpen) {
  if (candidates.length === 0) {
    els.voteOptions.innerHTML = `<p class="muted">No candidates to vote for yet.</p>`;
    els.voteBtn.disabled = true;
    return;
  }

  els.voteOptions.innerHTML = candidates
    .map(
      (c) => `
      <label class="vote-option">
        <input type="radio" name="candidate" value="${c.id}" required />
        <span>${escapeHtml(c.name)}</span>
      </label>`
    )
    .join("");

  els.voteBtn.disabled = !isOpen || !currentAccount;
  if (!isOpen) {
    els.voteBtn.title = "Voting is currently closed.";
  } else {
    els.voteBtn.title = "";
  }
}

function escapeHtml(str) {
  const div = document.createElement("div");
  div.textContent = str;
  return div.innerHTML;
}


async function onVoteSubmit(event) {
  event.preventDefault();
  clearNotices();
  hide(els.txPanel);

  if (!writeContract) {
    showVoteError("Connect your wallet before voting.");
    return;
  }

  const selected = els.voteForm.querySelector('input[name="candidate"]:checked');
  if (!selected) {
    showVoteError("Select a candidate first.");
    return;
  }

  const candidateId = Number(selected.value);
  setButtonsPending(true);

  try {
    const tx = await writeContract.vote(candidateId);

    show(els.txPanel);
    els.txHashLink.textContent = shortenAddress(tx.hash);
    els.txHashLink.href = EXPLORER_TX_BASE_URL ? EXPLORER_TX_BASE_URL + tx.hash : "#";
    els.txStatus.textContent = "Pending confirmation…";
    els.txStatus.className = "tx-status";

    const receipt = await tx.wait();

    if (receipt.status === 1) {
      els.txStatus.textContent = "Confirmed";
      els.txStatus.className = "tx-status confirmed";
      showVoteSuccess("Your vote was recorded on-chain.");
      await loadContractState();
    } else {
      els.txStatus.textContent = "Failed";
      els.txStatus.className = "tx-status failed";
      showVoteError("The transaction was mined but reverted.");
    }
  } catch (err) {
    hide(els.txPanel);
    showVoteError(describeError(err));
  } finally {
    setButtonsPending(false);
  }
}


async function checkAdmin() {
  if (!readContract || !currentAccount) {
    hide(els.adminSection);
    return;
  }

  try {
    const adminAddress = await readContract.admin();
    const isAdmin = adminAddress.toLowerCase() === currentAccount.toLowerCase();
    if (isAdmin) {
      show(els.adminSection);
    } else {
      hide(els.adminSection);
    }
  } catch (err) {
    // If admin() isn't readable for some reason, fail safe by hiding controls.
    hide(els.adminSection);
  }
}

async function onAddCandidateSubmit(event) {
  event.preventDefault();
  clearAdminNotices();

  const name = els.newCandidateName.value.trim();
  if (!name) return;

  setButtonsPending(true);
  try {
    const tx = await writeContract.addCandidate(name);
    await tx.wait();
    showAdminSuccess(`Candidate "${name}" added.`);
    els.newCandidateName.value = "";
    await loadContractState();
  } catch (err) {
    showAdminError(describeError(err));
  } finally {
    setButtonsPending(false);
  }
}

async function onStartVoting() {
  clearAdminNotices();
  setButtonsPending(true);
  try {
    const tx = await writeContract.startVoting();
    await tx.wait();
    showAdminSuccess("Voting period started.");
    await loadContractState();
  } catch (err) {
    showAdminError(describeError(err));
  } finally {
    setButtonsPending(false);
  }
}

async function onEndVoting() {
  clearAdminNotices();
  setButtonsPending(true);
  try {
    const tx = await writeContract.endVoting();
    await tx.wait();
    showAdminSuccess("Voting period ended.");
    await loadContractState();
  } catch (err) {
    showAdminError(describeError(err));
  } finally {
    setButtonsPending(false);
  }
}

init();
