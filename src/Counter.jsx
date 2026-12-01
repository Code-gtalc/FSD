import { useState } from 'react';

export default function Counter() {
  const [count, setCount] = useState(0);

  return (
    <section className="react-counter-card" aria-label="Interactive counter">
      <p className="react-lab-eyebrow">USESTATE</p>
      <h3>Click counter</h3>
      <p className="react-counter-value" aria-live="polite">
        {count}
      </p>
      <div className="react-counter-actions">
        <button type="button" onClick={() => setCount((currentCount) => currentCount + 1)}>
          Increase
        </button>
        <button
          type="button"
          onClick={() => setCount((currentCount) => Math.max(0, currentCount - 1))}
          disabled={count === 0}
        >
          Decrease
        </button>
        <button
          type="button"
          className="react-reset-button"
          onClick={() => setCount(0)}
          disabled={count === 0}
        >
          Reset
        </button>
      </div>
    </section>
  );
}
