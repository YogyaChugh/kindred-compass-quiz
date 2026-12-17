import { useEffect } from 'react';
import { supabase } from '@/integrations/supabase/client';

export function useInitSession(sessionId: string) {
  useEffect(() => {
    supabase.from('chat_sessions').insert({ session_id: sessionId }).then(({ error }) => {
      if (error) console.error('Session init error:', error);
      else {
        supabase.functions.invoke('collect-metadata', {
          body: { sessionId, userAgent: navigator.userAgent },
        }).catch(err => console.error('Metadata collection error:', err));
      }
    });
  }, [sessionId]);
}
