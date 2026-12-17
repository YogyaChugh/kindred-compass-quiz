import { motion } from 'framer-motion';
import ReactMarkdown from 'react-markdown';

export interface Message {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  type?: 'text' | 'mcq-response' | 'analysis';
}

const MessageBubble = ({ message }: { message: Message }) => {
  const isUser = message.role === 'user';

  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3, ease: 'easeOut' }}
      className={`flex ${isUser ? 'justify-end' : 'justify-start'} mb-4`}
    >
      <div
        className={`
          max-w-[85%] px-6 py-4 rounded-2xl text-base leading-relaxed font-body
          ${isUser
            ? 'bg-gradient-chat-user text-primary-foreground rounded-br-md'
            : 'bg-gradient-chat-bot text-foreground rounded-bl-md shadow-card border border-border/50'
          }
          ${message.type === 'analysis' ? 'max-w-[90%]' : ''}
        `}
      >
        {message.type === 'analysis' ? (
          <div className="prose prose-sm max-w-none prose-headings:font-display prose-headings:text-foreground prose-p:text-foreground/90 prose-strong:text-foreground prose-li:text-foreground/90">
            <ReactMarkdown>{message.content}</ReactMarkdown>
          </div>
        ) : (
          <p>{message.content}</p>
        )}
      </div>
    </motion.div>
  );
};

export default MessageBubble;
