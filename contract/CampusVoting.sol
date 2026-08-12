pragma solidity ^0.8.19;


contract CampusVoting {
    struct Candidate {
        uint256 id;
        string name;
        uint256 voteCount;
    }

    address public admin;
    bool public votingStarted;
    bool public votingEnded;
    uint256 public totalVotes;

    Candidate[] private candidates;
    mapping(address => bool) public hasVoted;

    event CandidateAdded(uint256 indexed candidateId, string name);
    event VotingStarted(uint256 timestamp);
    event VoteCast(address indexed voter, uint256 indexed candidateId);
    event VotingEnded(uint256 timestamp, uint256 totalVotes);

    modifier onlyAdmin() {
        require(msg.sender == admin, "Only admin can perform this action");
        _;
    }

    modifier votingIsActive() {
        require(votingStarted, "Voting has not started yet");
        require(!votingEnded, "Voting has already ended");
        _;
    }

    constructor() {
        admin = msg.sender;
    }

    /// Add a new candidate. Admin only, before voting starts.
    function addCandidate(string memory name) external onlyAdmin {
        require(!votingStarted, "Cannot add candidates after voting has started");
        require(bytes(name).length > 0, "Candidate name cannot be empty");

        uint256 candidateId = candidates.length;
        candidates.push(Candidate({id: candidateId, name: name, voteCount: 0}));

        emit CandidateAdded(candidateId, name);
    }

    /// Start voting. Admin only, requires >= 2 candidates, can only run once.
    function startVoting() external onlyAdmin {
        require(!votingStarted, "Voting has already been started");
        require(candidates.length >= 2, "At least two candidates are required");

        votingStarted = true;
        emit VotingStarted(block.timestamp);
    }

    /// Cast a vote for a candidate. One vote per address, only while active.
    function vote(uint256 candidateId) external votingIsActive {
        require(!hasVoted[msg.sender], "This address has already voted");
        require(candidateId < candidates.length, "Candidate does not exist");

        hasVoted[msg.sender] = true;
        candidates[candidateId].voteCount += 1;
        totalVotes += 1;

        emit VoteCast(msg.sender, candidateId);
    }

    /// End voting. Admin only, requires voting to currently be active.
    function endVoting() external onlyAdmin {
        require(votingStarted, "Voting has not started");
        require(!votingEnded, "Voting has already ended");

        votingEnded = true;
        emit VotingEnded(block.timestamp, totalVotes);
    }

    /// Get candidate information by id.
    function getCandidate(uint256 candidateId)
        external
        view
        returns (uint256 id, string memory name, uint256 voteCount)
    {
        require(candidateId < candidates.length, "Candidate does not exist");
        Candidate memory c = candidates[candidateId];
        return (c.id, c.name, c.voteCount);
    }

    /// Total number of registered candidates.
    function getCandidatesCount() external view returns (uint256) {
        return candidates.length;
    }

    function getWinner()
        external
        view
        returns (uint256 winnerId, string memory winnerName, uint256 winnerVoteCount)
    {
        require(votingEnded, "Winner can only be determined after voting has ended");
        require(candidates.length > 0, "No candidates available");

        uint256 winningVoteCount = 0;
        uint256 winningIndex = 0;

        for (uint256 i = 0; i < candidates.length; i++) {
            if (candidates[i].voteCount > winningVoteCount) {
                winningVoteCount = candidates[i].voteCount;
                winningIndex = i;
            }
        }

        Candidate memory winner = candidates[winningIndex];
        return (winner.id, winner.name, winner.voteCount);
    }
}
