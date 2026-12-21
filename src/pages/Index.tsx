import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { Heart, ArrowRight, Shield, Brain } from 'lucide-react';
import { Button } from '@/components/ui/button';
import ChatInterface from '@/components/ChatInterface';

const Index = () => {
  const [sessionId, setSessionId] = useState<string | null>(null);
  const navigate = useNavigate();

  const startChat = () => {
    setSessionId(crypto.randomUUID());
  };

  return (
    <div className="min-h-screen bg-gradient-hero">
      <AnimatePresence mode="wait">
        {!sessionId ? (
          <motion.div
            key="landing"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0, y: -20 }}
            className="min-h-screen flex flex-col items-center justify-center px-6"
          >
            <motion.div
              initial={{ opacity: 0, y: 30 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.8, ease: 'easeOut' }}
              className="text-center max-w-lg"
            >
              <motion.div
                initial={{ scale: 0 }}
                animate={{ scale: 1 }}
                transition={{ delay: 0.2, type: 'spring', stiffness: 200 }}
                className="w-16 h-16 rounded-2xl bg-gradient-chat-user flex items-center justify-center mx-auto mb-8 shadow-soft"
              >
                <Heart className="w-7 h-7 text-primary-foreground" />
              </motion.div>

              <h1 className="text-5xl md:text-6xl font-display font-bold text-foreground leading-tight mb-4">
                Uncover Your<br />
                <span className="text-primary italic">Dating Patterns!</span>
              </h1>

              <p className="text-muted-foreground font-body text-lg leading-relaxed mb-10 max-w-md mx-auto">
                A private, AI-guided conversation to help you
                understand your relationship tendencies.
                Discover what you truly seek in love.
              </p>

              <div className="flex flex-col items-center gap-3">
                <Button
                  onClick={() => navigate('/quiz')}
                  className="rounded-full px-8 py-6 text-base font-body font-medium bg-primary hover:bg-primary/90 text-primary-foreground shadow-soft transition-all hover:shadow-lg hover:scale-[1.02] active:scale-[0.98]"
                >
                  Take the 60-second quiz
                  <ArrowRight className="ml-2 h-4 w-4" />
                </Button>
                <button
                  onClick={startChat}
                  className="font-body text-sm font-medium text-primary min-h-[44px] px-3"
                >
                  Or talk it through in a chat
                </button>
              </div>
            </motion.div>

            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ delay: 0.6 }}
              className="flex gap-8 mt-16 text-muted-foreground"
            >
              <div className="flex items-center gap-2 text-xs font-body">
                <Shield className="h-3.5 w-3.5" />
                <span>Anonymous, no sign-up</span>
              </div>
              <div className="flex items-center gap-2 text-xs font-body">
                <Brain className="h-3.5 w-3.5" />
                <span>AI-Powered Insights</span>
              </div>
            </motion.div>
          </motion.div>
        ) : (
          <motion.div
            key="chat"
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5 }}
            className="min-h-screen pt-4"
          >
            <ChatInterface sessionId={sessionId} />
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};

export default Index;
