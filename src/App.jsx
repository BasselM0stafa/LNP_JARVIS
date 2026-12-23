import { useCallback, useRef, useState } from 'react';
import GameCanvas from './components/GameCanvas.jsx';
import { FORMULATION_SKINS, PEG_OPTIONS } from './game/skins.js';
import './App.css';

const INITIAL_HUD = {
  mode: 'ready',
  outcomeType: null,
  hitGoalId: null,
  controlMode: 'cube',
  progress: 0,
  bestProgress: 0,
  attempt: 1,
  stageName: 'FAST FLOW',
  stageRange: 'STAGE 1',
  reverseActive: false,
  shieldRemaining: 0,
  skinId: 'mc3',
  skinName: 'MC3',
  pegId: 'peg100',
  pegName: 'Standard',
  runTime: 0,
  muted: false,
  assetsReady: false,
  assetProgress: 0,
};

const OUTCOME_COPY = {
  cleared: {
    tag: 'OOPS!',
    title: 'Caught by Muscle Cell!',
    tone: 'danger',
  },
  bypass: {
    tag: 'OFF COURSE',
    title: 'Missed the Exit Vessel!',
    tone: 'gold',
  },
  tissue: {
    tag: 'STUCK!',
    title: 'Trapped on a Sticky Pad!',
    tone: 'tissue',
  },
  lymph: {
    tag: 'VICTORY!',
    title: 'You Reached the Lymph Vessel!',
    tone: 'win',
  },
};

function MuteIcon({ muted }) {
  return (
    <svg
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" />
      {muted ? (
        <>
          <line x1="22" y1="9" x2="16" y2="15" />
          <line x1="16" y1="9" x2="22" y2="15" />
        </>
      ) : (
        <>
          <path d="M15.54 8.46a5 5 0 0 1 0 7.07" />
          <path d="M19.07 4.93a10 10 0 0 1 0 14.14" />
        </>
      )}
    </svg>
  );
}

export default function App() {
  const engineRef = useRef(null);
  const [hud, setHud] = useState(INITIAL_HUD);

  const handleHudUpdate = useCallback((snapshot) => {
    setHud(snapshot);
  }, []);

  const selectSkin = (skinId) => engineRef.current?.setSkin(skinId);
  const selectPeg = (pegId) => engineRef.current?.setPeg(pegId);

  const handleLaunch = () => {
    engineRef.current?.pressJump();
    engineRef.current?.releaseJump();
  };

  const handleRetry = (resetAll = false) => {
    engineRef.current?.retry(resetAll);
  };

  const handleReturnMenu = () => {
    engineRef.current?.resetRun('ready');
  };

  const handleToggleMute = (e) => {
    e.stopPropagation();
    engineRef.current?.toggleMute();
  };

  const outcomeInfo = OUTCOME_COPY[hud.outcomeType] || OUTCOME_COPY.cleared;

  return (
    <main className="app-shell">
      <div className="viewport-frame">
        <GameCanvas engineRef={engineRef} onHudUpdate={handleHudUpdate} />

        {/* Clean Top HUD Bar */}
        <header className="hud-top">
          <div className="hud-left">
            <span className="hud-tag">JARVIS: LNP DASH</span>
            <span className="stage-pill">
              {hud.stageRange} · {hud.stageName}
            </span>
            {hud.shieldRemaining > 0 && (
              <span className="shield-pill">SHIELD ACTIVE</span>
            )}
            {hud.reverseActive && (
              <span className="reverse-pill">HEADWIND</span>
            )}
          </div>

          <div className="progress-panel" aria-label={`Progress ${hud.progress}%`}>
            <div className="progress-track">
              <div
                className="progress-fill"
                style={{ width: `${hud.progress}%` }}
              />
            </div>
            <span className="progress-label">{hud.progress}%</span>
          </div>

          <div className="hud-right">
            <span className="try-pill">Try #{hud.attempt}</span>
            <button
              type="button"
              className="mute-btn"
              onClick={handleToggleMute}
              title={hud.muted ? 'Unmute audio (M)' : 'Mute audio (M)'}
              aria-label={hud.muted ? 'Unmute audio' : 'Mute audio'}
            >
              <MuteIcon muted={hud.muted} />
            </button>
          </div>
        </header>

        {/* Clean Start Screen */}
        {hud.mode === 'ready' && (
          <section className="overlay">
            <div className="overlay-card start-card">
              <div className="start-header">
                <p className="eyebrow">DODGE · BOUNCE · GLIDE</p>
                <h1 className="title">JARVIS: LNP DASH</h1>
                <p className="subtitle">
                  Escape the muscle tissue and reach the glowing blue lymph vessel!
                </p>
              </div>

              <div className="picker-group">
                <span className="picker-label">CHOOSE YOUR RUNNER</span>
                <div className="skin-grid">
                  {Object.values(FORMULATION_SKINS).map((skin) => {
                    const active = hud.skinId === skin.id;
                    return (
                      <button
                        key={skin.id}
                        type="button"
                        className={`skin-card ${active ? 'active' : ''} ${skin.id === 'dogim4' ? 'hard' : ''}`}
                        onClick={() => selectSkin(skin.id)}
                      >
                        <div className="skin-card-top">
                          <span className="skin-name">{skin.name}</span>
                          <span className={`skin-badge ${skin.id === 'dogim4' ? 'badge-hard' : ''}`}>
                            {skin.badge}
                          </span>
                        </div>
                        <span className="skin-sub">{skin.subtitle}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="picker-group">
                <span className="picker-label">SIZE</span>
                <div className="toggle-pair">
                  {Object.values(PEG_OPTIONS).map((peg) => (
                    <button
                      key={peg.id}
                      type="button"
                      className={`toggle-btn ${hud.pegId === peg.id ? 'active' : ''}`}
                      onClick={() => selectPeg(peg.id)}
                      title={peg.note}
                    >
                      {peg.name}
                    </button>
                  ))}
                </div>
              </div>

              <button type="button" className="primary-btn launch-btn" onClick={handleLaunch}>
                {hud.assetsReady ? 'PLAY' : 'LOADING…'}
              </button>

              <div className="hints">
                <span><kbd>Space</kbd>/<kbd>↑</kbd>/<kbd>W</kbd>/Click: Jump (Hold to Fly in Stage 4)</span>
                <span><kbd>R</kbd> Retry</span>
                <span><kbd>M</kbd> Mute</span>
              </div>
            </div>
          </section>
        )}

        {/* Friendly Fail Modal */}
        {hud.mode === 'dead' && (
          <section className="overlay">
            <div className={`overlay-card outcome-card tone-${outcomeInfo.tone}`}>
              <p className={`status-label tone-${outcomeInfo.tone}`}>{outcomeInfo.tag}</p>
              <h2 className="outcome-title">{outcomeInfo.title}</h2>
              <div className="stat-row">
                <span>REACHED <strong>{hud.progress}%</strong></span>
                <span>BEST <strong>{hud.bestProgress}%</strong></span>
                <span>RUNNER <strong>{hud.skinName}</strong></span>
              </div>
              <div className="outcome-actions">
                <button
                  type="button"
                  className={`primary-btn tone-btn-${outcomeInfo.tone}`}
                  onClick={() => handleRetry(false)}
                >
                  TRY AGAIN (R / TAP)
                </button>
                <button type="button" className="ghost-btn" onClick={handleReturnMenu}>
                  MENU
                </button>
              </div>
            </div>
          </section>
        )}

        {/* Victory Modal */}
        {hud.mode === 'won' && (
          <section className="overlay">
            <div className="overlay-card outcome-card tone-win">
              <p className="status-label tone-win">
                {hud.hitGoalId === 'center' ? 'MAIN GOAL RING' : 'SIDE SAVE RING'}
              </p>
              <h2 className="outcome-title">{OUTCOME_COPY.lymph.title}</h2>
              <div className="stat-row">
                <span>RUNNER <strong>{hud.skinName}</strong></span>
                <span>SIZE <strong>{hud.pegName}</strong></span>
                <span>TRIES <strong>{hud.attempt}</strong></span>
              </div>
              <div className="outcome-actions">
                <button type="button" className="primary-btn" onClick={() => handleRetry(true)}>
                  PLAY AGAIN
                </button>
                <button type="button" className="ghost-btn" onClick={handleReturnMenu}>
                  CHANGE RUNNER
                </button>
              </div>
            </div>
          </section>
        )}

        {/* Clean Bottom Control Hint */}
        {hud.mode === 'playing' && (
          <footer className="hud-bottom">
            <span>
              {hud.controlMode === 'ship'
                ? 'HOLD TO FLY UP · RELEASE TO DROP'
                : 'HOLD SPACE / TAP TO JUMP · TAP BUBBLES IN MID-AIR'}
            </span>
            <span>BEST {hud.bestProgress}%</span>
          </footer>
        )}
      </div>
    </main>
  );
}
