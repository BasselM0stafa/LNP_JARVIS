import { useEffect, useRef } from 'react';
import { GameEngine } from '../game/engine.js';

export default function GameCanvas({ engineRef, onHudUpdate }) {
  const canvasRef = useRef(null);
  const hudCallbackRef = useRef(onHudUpdate);
  const activePointersRef = useRef(new Set());

  useEffect(() => {
    hudCallbackRef.current = onHudUpdate;
  }, [onHudUpdate]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return undefined;

    const engine = new GameEngine(canvas, (snapshot) => {
      if (hudCallbackRef.current) hudCallbackRef.current(snapshot);
    });
    engineRef.current = engine;
    engine.start();

    const handleResize = () => engine.handleResize();
    const resizeObserver = new ResizeObserver(handleResize);
    if (canvas.parentElement) {
      resizeObserver.observe(canvas.parentElement);
    }
    window.addEventListener('orientationchange', handleResize);
    window.visualViewport?.addEventListener('resize', handleResize);

    const handleKeyDown = (e) => {
      if (
        e.code === 'Space' ||
        e.code === 'ArrowUp' ||
        e.code === 'KeyW'
      ) {
        e.preventDefault();
        if (!e.repeat) {
          engine.pressJump();
        }
      } else if (e.code === 'KeyR') {
        e.preventDefault();
        engine.retry();
      } else if (e.code === 'KeyM') {
        e.preventDefault();
        engine.toggleMute();
      }
    };

    const handleKeyUp = (e) => {
      if (
        e.code === 'Space' ||
        e.code === 'ArrowUp' ||
        e.code === 'KeyW'
      ) {
        engine.releaseJump();
      }
    };

    const handleBlur = () => {
      activePointersRef.current.clear();
      engine.releaseJump();
    };

    window.addEventListener('keydown', handleKeyDown, { passive: false });
    window.addEventListener('keyup', handleKeyUp);
    window.addEventListener('blur', handleBlur);

    return () => {
      resizeObserver.disconnect();
      window.removeEventListener('orientationchange', handleResize);
      window.visualViewport?.removeEventListener('resize', handleResize);
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
      window.removeEventListener('blur', handleBlur);
      engine.destroy();
      engineRef.current = null;
    };
  }, [engineRef]);

  const handlePointerDown = (e) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    e.preventDefault();
    e.currentTarget.setPointerCapture?.(e.pointerId);
    activePointersRef.current.add(e.pointerId);
    engineRef.current?.pressJump();
  };

  const handlePointerUp = (e) => {
    activePointersRef.current.delete(e.pointerId);
    if (activePointersRef.current.size === 0) {
      engineRef.current?.releaseJump();
    }
  };

  return (
    <canvas
      ref={canvasRef}
      className="game-canvas"
      aria-label="Jarvis: LNP Dash game canvas"
      onContextMenu={(e) => e.preventDefault()}
      onPointerDown={handlePointerDown}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerUp}
      onLostPointerCapture={handlePointerUp}
    />
  );
}
