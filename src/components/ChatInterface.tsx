import { useState, useRef, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Send } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import MessageBubble, { Message } from '@/components/MessageBubble';
import {
  FIRST_QUESTION_ID,
  getQuestion,
  processQuestionText,
} from '@/lib/questions';
import { supabase } from '@/integrations/supabase/client';
import { useInitSession } from '@/hooks/useInitSession';
import { useChatFlow } from '@/hooks/useChatFlow';

interface ChatInterfaceProps {
  sessionId: string;
}

type Phase = 'mcq' | 'ai' | 'done';

const ChatInterface = ({ sessionId }: ChatInterfaceProps) => {
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState('');
  const [currentQuestionId, setCurrentQuestionId] = useState<string | null>(FIRST_QUESTION_ID);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [isTyping, setIsTyping] = useState(false);
  const [phase, setPhase] = useState<Phase>('mcq');
  const [showCta, setShowCta] = useState(false);
  const [aiHistory, setAiHistory] = useState<{ role: string; content: string }[]>([]);
  const scrollRef = useRef<HTMLDivElement>(null);

  const scrollToBottom = useCallback(() => {
    setTimeout(() => {
      scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: 'smooth' });
    }, 100);
  }, []);

  const saveMessage = useCallback(async (role: string, content: string, messageType = 'text') => {
    await supabase.from('chat_messages').insert({
      session_id: sessionId,
      role,
      content,
      message_type: messageType,
    });
  }, [sessionId]);

  const addBotMessage = useCallback((content: string, type?: Message['type']) => {
    const msg: Message = { id: crypto.randomUUID(), role: 'assistant', content, type };
    setMessages(prev => [...prev, msg]);
    saveMessage('assistant', content, type || 'text');
    scrollToBottom();
  }, [scrollToBottom, saveMessage]);

  const showTypingThenMessage = useCallback((content: string, type?: Message['type'], delay?: number) => {
    setIsTyping(true);
    scrollToBottom();
    setTimeout(() => {
      setIsTyping(false);
      addBotMessage(content, type);
    }, delay ?? (600 + Math.random() * 800));
  }, [addBotMessage, scrollToBottom]);

  const askQuestion = useCallback((questionId: string, currentAnswers: Record<string, string>) => {
    const q = getQuestion(questionId);
    if (!q) return;
    showTypingThenMessage(processQuestionText(q.text, currentAnswers));
  }, [showTypingThenMessage]);

  // Send message to AI and get next question or analysis
  const sendToAI = useCallback(async (userText: string, history: { role: string; content: string }[], currentAnswers: Record<string, string>) => {
    setIsTyping(true);
    scrollToBottom();

    const newHistory = [...history, { role: 'user', content: userText }];

    try {
      const { data, error } = await supabase.functions.invoke('chat-flow', {
        body: { messages: newHistory, answers: currentAnswers },
      });

      setIsTyping(false);

      if (error) throw error;

      const content = data?.content || "Tell me more about that.";
      const isAnalysis = data?.isAnalysis || false;

      const updatedHistory = [...newHistory, { role: 'assistant', content }];
      setAiHistory(updatedHistory);

      if (isAnalysis) {
        addBotMessage(content, 'analysis');
        setPhase('done');

        // Save to DB through the update-session function; visitors can't edit sessions directly.
        await supabase.functions.invoke('update-session', {
          body: { sessionId, completed: true, answers: currentAnswers, analysis: content },
        });

        // Ask for feedback after a delay
        setTimeout(() => {
          setCurrentQuestionId('feedback');
          askQuestion('feedback', currentAnswers);
        }, 1500);
      } else {
        addBotMessage(content);
      }
    } catch (err) {
      console.error('AI error:', err);
      setIsTyping(false);
      addBotMessage("Hey, can you tell me a bit more about that?");
    }
  }, [addBotMessage, askQuestion, scrollToBottom, sessionId]);

  // Initialize session
  useInitSession(sessionId);

  // Start the flow
  useChatFlow(() => {
    showTypingThenMessage("Hey! This is just a casual chat to help you see your dating patterns more clearly. No judgment, just clarity.");
    setTimeout(() => askQuestion(FIRST_QUESTION_ID, {}), 2000);
  });

  const currentQuestion = currentQuestionId ? getQuestion(currentQuestionId) : undefined;

  const handleAnswer = async (value: string, displayText?: string) => {
    if (phase === 'done' && currentQuestionId !== 'feedback') return;

    const display = displayText || value;
    const userMsg: Message = { id: crypto.randomUUID(), role: 'user', content: display };
    setMessages(prev => [...prev, userMsg]);
    saveMessage('user', display);

    const newAnswers = { ...answers, [currentQuestion?.id || 'response']: value };
    setAnswers(newAnswers);

    // Handle feedback
    if (currentQuestionId === 'feedback') {
      setCurrentQuestionId(null);
      setTimeout(() => {
        showTypingThenMessage("Thanks for letting me know. Take care of yourself 💛");
        setTimeout(() => setShowCta(true), 1500);
      }, 400);
      await supabase.functions.invoke('update-session', { body: { sessionId, answers: newAnswers } });
      return;
    }

    // MCQ phase: after q1, switch to AI
    if (phase === 'mcq') {
      if (currentQuestionId === 'name') {
        setCurrentQuestionId('q1');
        setTimeout(() => askQuestion('q1', newAnswers), 400);
      } else if (currentQuestionId === 'q1') {
        // After selecting dating status, switch to AI-driven conversation
        setCurrentQuestionId(null);
        setPhase('ai');
        setTimeout(() => {
          sendToAI(`My dating status: ${display}`, [], newAnswers);
        }, 400);
      }
    } else if (phase === 'ai') {
      // Send typed response to AI
      sendToAI(value, aiHistory, newAnswers);
    }

    scrollToBottom();
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!input.trim()) return;
    handleAnswer(input.trim());
    setInput('');
  };

  const showTextInput = !isTyping && (
    (phase === 'mcq' && currentQuestion?.type === 'text' && currentQuestionId !== null) ||
    (phase === 'ai' && currentQuestionId === null)
  );

  const showMCQ = !isTyping && phase === 'mcq' && currentQuestion?.type === 'mcq' && currentQuestionId !== null && messages.length > 0;
  const showFeedbackMCQ = !isTyping && phase === 'done' && currentQuestionId === 'feedback' && currentQuestion?.type === 'mcq';

  return (
    <div className="flex flex-col h-[calc(100vh-2rem)] max-w-3xl mx-auto">
      <div ref={scrollRef} className="flex-1 overflow-y-auto px-4 py-6 space-y-1">
        {messages.map(msg => (
          <MessageBubble key={msg.id} message={msg} />
        ))}

        {isTyping && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            className="flex justify-start mb-4"
          >
            <div className="bg-gradient-chat-bot border border-border/50 rounded-2xl rounded-bl-md px-6 py-4 shadow-card">
              <div className="flex gap-1.5">
                {[0, 1, 2].map(i => (
                  <motion.div
                    key={i}
                    className="w-2 h-2 rounded-full bg-primary/40"
                    animate={{ y: [0, -6, 0] }}
                    transition={{ duration: 0.6, repeat: Infinity, delay: i * 0.15 }}
                  />
                ))}
              </div>
            </div>
          </motion.div>
        )}
      </div>

      <AnimatePresence>
        {(showMCQ || showFeedbackMCQ) && currentQuestion?.options && (
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 10 }}
            className="px-4 pb-3"
          >
            <div className="flex flex-wrap gap-2 justify-center">
              {currentQuestion.options.map(opt => (
                <Button
                  key={opt.value}
                  variant="outline"
                  className="rounded-full border-primary/20 hover:bg-accent hover:border-primary/40 text-base font-body transition-all px-5 py-2.5"
                  onClick={() => handleAnswer(opt.value, opt.label)}
                >
                  {opt.label}
                </Button>
              ))}
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {showTextInput && (
        <motion.form
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          onSubmit={handleSubmit}
          className="px-4 pb-4"
        >
          <div className="flex gap-2 bg-card border border-border rounded-2xl p-2 shadow-card">
            <Input
              value={input}
              onChange={e => setInput(e.target.value)}
              placeholder={currentQuestion?.placeholder || 'Type your response...'}
              className="border-0 bg-transparent focus-visible:ring-0 font-body text-sm"
              autoFocus
            />
            <Button
              type="submit"
              size="icon"
              className="rounded-xl bg-primary hover:bg-primary/90 shrink-0"
              disabled={!input.trim()}
            >
              <Send className="h-4 w-4" />
            </Button>
          </div>
        </motion.form>
      )}

      <AnimatePresence>
        {showCta && (
          <motion.div
            initial={{ opacity: 0, y: 15 }}
            animate={{ opacity: 1, y: 0 }}
            className="px-4 pb-4 flex justify-center"
          >
            <a
              href="https://meant2bae.com"
              target="_blank"
              rel="noopener noreferrer"
              className="block w-full max-w-md rounded-full bg-primary hover:bg-primary/90 text-primary-foreground text-center font-body font-semibold py-3.5 px-8 transition-all shadow-lg"
            >
              Visit meant2bae.com
            </a>
          </motion.div>
        )}
      </AnimatePresence>

      <div className="text-center pb-3">
        <span className="text-[10px] text-muted-foreground font-body">
          Anonymous: no sign-up, no name needed
        </span>
      </div>
    </div>
  );
};

export default ChatInterface;
