// The full conversation of one test: user, agent, and every tool call.
import type { CSSProperties } from 'react';
import type { TranscriptStep } from '../types';
import { ChevronIcon, ToolIcon } from './icons';

export default function Transcript({ steps }: { steps: TranscriptStep[] }) {
  return (
    <div className="transcript">
      {steps.map((step, i) => {
        // Turns arrive one after another, like the conversation did (capped so long chats don't wait).
        const style = { '--i': Math.min(i, 8) } as CSSProperties;
        if (step.role === 'tool') {
          return (
            <details className="step tool" key={i} style={style}>
              <summary>
                <ToolIcon size={14} /> Called <code>{step.tool}</code>
                <span className="muted"> ({JSON.stringify(step.arguments)})</span>
                <span className="badge muted">{step.source ?? 'source unknown'}</span>
                <span className="chevron"><ChevronIcon size={14} /></span>
              </summary>
              <pre>{JSON.stringify(step.output, null, 2)}</pre>
            </details>
          );
        }
        return (
          <div className={`step ${step.role}`} key={i} style={style}>
            <span className="who">{step.role === 'user' ? 'User' : step.role === 'agent' ? 'Agent' : 'Error'}</span>
            <div className="bubble">{step.content}</div>
          </div>
        );
      })}
    </div>
  );
}
