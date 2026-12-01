import { useEffect } from 'react';
import './FeedbackMessage.css';

export type Feedback = {
  type: 'success' | 'error' | 'loading' | 'info';
  text: string;
};

interface FeedbackMessageProps {
  feedback: Feedback | null;
  onDismiss?: () => void;
  /** Fixa o aviso no rodapé da tela, visível mesmo com a página rolada. */
  flutuante?: boolean;
}

export function FeedbackMessage({ feedback, onDismiss, flutuante }: FeedbackMessageProps) {
  useEffect(() => {
    if (feedback && feedback.type !== 'loading' && onDismiss) {
      const timer = setTimeout(() => {
        onDismiss();
      }, 5000);
      return () => clearTimeout(timer);
    }
  }, [feedback, onDismiss]);

  if (!feedback) return null;

  return (
    <div
      className={`feedback-message feedback-${feedback.type}${flutuante ? ' feedback-flutuante' : ''}`}
      role={feedback.type === 'error' ? 'alert' : 'status'}
      aria-live="polite"
    >
      <span className="feedback-icon" aria-hidden="true">
        {feedback.type === 'success' && '✓'}
        {feedback.type === 'error' && '!'}
        {feedback.type === 'loading' && <span className="loading-spinner"></span>}
        {feedback.type === 'info' && 'i'}
      </span>
      <span>{feedback.text}</span>
      {onDismiss && feedback.type !== 'loading' && (
        <button type="button" onClick={onDismiss} aria-label="Fechar mensagem">×</button>
      )}
    </div>
  );
}

