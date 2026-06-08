import React, { useState, useEffect } from "react";
import { io, Socket } from "socket.io-client";
import "./App.css";

export interface Player {
  username: string;
  choice: number | null;
}

export interface Room {
  players: {
    [socketId: string]: Player;
  };
}

export interface GameResult {
  result: "WIN" | "LOSE";
  choices: { [socketId: string]: Player };
}

export interface RematchUpdate {
  votesReceived: number;
  totalRequired: number;
}

export interface ServerToClientEvents {
  room_joined: (roomId: string) => void;
  room_data: (data: Room) => void;
  game_result: (data: GameResult | null) => void;
  error_message: (msg: string) => void;
  rematch_update: (data: RematchUpdate) => void; // New listener signature
}

export interface ClientToServerEvents {
  create_room: (data: { roomId: string; username: string }) => void;
  join_room: (data: { roomId: string; username: string }) => void;
  submit_choice: (data: { roomId: string; choice: number }) => void;
  reset_game: (data: { roomId: string }) => void;
}

const socket: Socket<ServerToClientEvents, ClientToServerEvents> = io(
  "https://number-sync-game-back.onrender.com"
);
const generateRoomHash = (): string =>
  Math.random().toString(36).substring(2, 7).toUpperCase();

function App() {
  const [username, setUsername] = useState<string>("");
  const [roomId, setRoomId] = useState<string>("");
  const [currentRoom, setCurrentRoom] = useState<string | null>(null);
  const [roomData, setRoomData] = useState<Room | null>(null);
  const [myChoice, setMyChoice] = useState<number | null>(null);
  const [gameResult, setGameResult] = useState<GameResult | null>(null);
  const [error, setError] = useState<string>("");

  // Track dynamic voting status on the client side
  const [rematchStatus, setRematchStatus] = useState<RematchUpdate | null>(
    null
  );
  const [hasVotedRematch, setHasVotedRematch] = useState<boolean>(false);

  useEffect(() => {
    socket.on("room_joined", (id: string) => {
      setCurrentRoom(id);
      setError("");
    });

    socket.on("room_data", (data: Room) => setRoomData(data));

    socket.on("game_result", (data: GameResult | null) => {
      setGameResult(data);
      if (data === null) {
        // Round has officially reset! Reset component local states
        setMyChoice(null);
        setRematchStatus(null);
        setHasVotedRematch(false);
      }
    });

    socket.on("rematch_update", (data: RematchUpdate) => {
      setRematchStatus(data);
    });

    socket.on("error_message", (msg: string) => setError(msg));

    return () => {
      socket.off("room_joined");
      socket.off("room_data");
      socket.off("game_result");
      socket.off("rematch_update");
      socket.off("error_message");
    };
  }, []);

  const handleCreateRoom = (): void => {
    if (!username.trim()) return setError("Please enter a username first!");
    const generatedHash = generateRoomHash();
    socket.emit("create_room", { roomId: generatedHash, username });
  };

  const handleJoinRoom = (): void => {
    if (!username.trim()) return setError("Please enter a username first!");
    if (!roomId.trim()) return setError("Please enter a valid room code!");
    socket.emit("join_room", { roomId: roomId.toUpperCase(), username });
  };

  const handleSelectNumber = (num: number): void => {
    if (!currentRoom) return;
    setMyChoice(num);
    socket.emit("submit_choice", { roomId: currentRoom, choice: num });
  };

  const handlePlayAgain = (): void => {
    if (!currentRoom) return;
    setHasVotedRematch(true);
    socket.emit("reset_game", { roomId: currentRoom });
  };

  const handleLeaveRoom = (): void => {
    window.location.reload();
  };

  // --- LOBBY SCREEN RENDER ---
  if (!currentRoom) {
    return (
      <div className="game-container">
        <div className="game-card">
          <h1 className="title">🔮 Mind Sync</h1>
          <p className="subtitle">Can everyone guess the exact same number?</p>

          <input
            type="text"
            placeholder="Your Username"
            value={username}
            onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
              setUsername(e.target.value)
            }
            className="input-field"
          />

          <div className="section-divider" />

          <button onClick={handleCreateRoom} className="btn btn-success">
            ✨ Create New Room Hash
          </button>

          <p className="btn-text">— OR JOIN EXISTING —</p>

          <input
            type="text"
            placeholder="Enter Room Hash (e.g., A8F2D)"
            value={roomId}
            onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
              setRoomId(e.target.value)
            }
            className="input-field uppercase"
          />
          <button onClick={handleJoinRoom} className="btn btn-primary">
            Join Room
          </button>

          {error && <p className="error-text">⚠️ {error}</p>}
        </div>
      </div>
    );
  }

  const playerList: Player[] = roomData ? Object.values(roomData.players) : [];
  const totalPlayers: number = playerList.length;
  const readyPlayers: number = playerList.filter(
    (p) => p.choice !== null
  ).length;

  // --- MAIN CONTENT RENDER ---
  return (
    <div className="game-container">
      <div className="game-card wide">
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            marginBottom: "20px",
          }}
        >
          <div style={{ textAlign: "left" }}>
            <span className="label-muted">ROOM CODE</span>
            <h2 className="room-code">{currentRoom}</h2>
          </div>
          <div className="status-badge">
            🟢 {readyPlayers} / {totalPlayers} Ready
          </div>
        </div>

        {!gameResult ? (
          <div>
            <h3 style={{ fontWeight: "500", color: "#cbd5e1" }}>
              Pick your telepathic number:
            </h3>

            <div className="number-grid">
              {Array.from({ length: 10 }).map((_, i) => {
                const num = i + 1;
                const isPicked = myChoice === num;
                return (
                  <button
                    key={num}
                    disabled={myChoice !== null}
                    onClick={() => handleSelectNumber(num)}
                    className={`num-btn ${isPicked ? "selected" : ""}`}
                  >
                    {num}
                  </button>
                );
              })}
            </div>

            {myChoice ? (
              <div className="alert-banner">
                Locked in <strong>{myChoice}</strong>. Waiting for remaining
                minds...
              </div>
            ) : (
              <p className="label-muted">
                Game evaluates when everyone locks in.
              </p>
            )}

            <div className="player-list-section">
              <h4 style={{ color: "var(--text-muted)", marginBottom: "10px" }}>
                Active Minds in Room:
              </h4>
              {playerList.map((player, index) => (
                <div key={index} className="player-row">
                  <span>
                    👤 {player.username}{" "}
                    {player.username === username && (
                      <small style={{ color: "var(--text-dark)" }}>(You)</small>
                    )}
                  </span>
                  <span
                    style={{
                      color:
                        player.choice !== null
                          ? "var(--success)"
                          : "var(--warning)",
                    }}
                  >
                    {player.choice !== null ? "✅ Ready" : "⏳ Thinking..."}
                  </span>
                </div>
              ))}
            </div>
          </div>
        ) : (
          // --- RESULTS & VOTING SCREEN ---
          <div>
            {gameResult.result === "WIN" ? (
              <div>
                <h1
                  className="text-win"
                  style={{ fontSize: "2.5rem", margin: "0 0 10px 0" }}
                >
                  🎉 SYNCED!
                </h1>
                <p className="subtitle">
                  Absolute telepathy. Everyone matched perfectly!
                </p>
              </div>
            ) : (
              <div>
                <h1
                  className="text-lose"
                  style={{ fontSize: "2.5rem", margin: "0 0 10px 0" }}
                >
                  ❌ ASYNCED
                </h1>
                <p className="subtitle">
                  The wavelengths didn't cross this time.
                </p>
              </div>
            )}

            <div className="results-box">
              <h3 className="results-header">Final Disclosures:</h3>
              {Object.values(gameResult.choices).map((player, idx) => (
                <div key={idx} className="result-row">
                  <span>{player.username}</span>
                  <strong className="result-number">{player.choice}</strong>
                </div>
              ))}
            </div>

            {/* Realtime Rematch Acceptance Status Counter */}
            {rematchStatus && (
              <p
                style={{
                  margin: "10px 0",
                  color: "var(--warning)",
                  fontWeight: "500",
                }}
              >
                ⏳ Rematch Agreement: {rematchStatus.votesReceived} /{" "}
                {rematchStatus.totalRequired} accepted
              </p>
            )}

            <div style={{ display: "flex", gap: "15px", marginTop: "15px" }}>
              <button
                onClick={handlePlayAgain}
                className="btn btn-success"
                disabled={hasVotedRematch}
                style={{
                  margin: 0,
                  opacity: hasVotedRematch ? 0.6 : 1,
                  cursor: hasVotedRematch ? "not-allowed" : "pointer",
                }}
              >
                {hasVotedRematch ? "✔ Voted Yes" : "🔄 Play Again"}
              </button>
              <button
                onClick={handleLeaveRoom}
                className="btn btn-danger"
                style={{ margin: 0 }}
              >
                🚪 Leave Room
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

export default App;
