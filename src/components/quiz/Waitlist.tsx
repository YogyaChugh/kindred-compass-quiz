import { useState } from 'react';
import { Copy, Check } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { leadStore, type SavedLead } from '@/lib/leadStore';
import { inviteLink } from '@/lib/referral';

const Waitlist = ({ lead }: { lead: SavedLead }) => {
  const [joined, setJoined] = useState(lead.source === 'waitlist');
  const [saving, setSaving] = useState(false);
  const [note, setNote] = useState('');
  const link = inviteLink(lead.referralCode);

  const join = async () => {
    setSaving(true);
    try {
      await leadStore.save({ ...lead, source: 'waitlist' });
      setJoined(true);
    } catch {
      setNote('Something went wrong. Please try again.');
    } finally {
      setSaving(false);
    }
  };

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(link);
      setNote('Link copied.');
    } catch {
      setNote('Copy the link above by hand.');
    }
  };

  return (
    <section className="rounded-3xl bg-card border border-border/60 p-6 shadow-card">
      <h2 className="font-display text-3xl font-bold text-foreground">Get early access to Meant2Bae</h2>
      {!joined ? (
        <>
          <p className="font-body text-foreground/90 mt-2">
            Meant2Bae is built around patterns like yours. Join the waitlist with {lead.email}.
          </p>
          <Button onClick={join} disabled={saving} className="mt-4 w-full rounded-full h-12 font-body font-semibold shadow-soft">
            {saving ? 'Joining…' : 'Join the waitlist'}
          </Button>
        </>
      ) : (
        <>
          <p className="font-body text-foreground/90 mt-2 flex items-center gap-2">
            <Check className="w-4 h-4 text-primary" /> You're on the list.
          </p>
          <p className="font-body text-foreground/90 mt-3">
            Share your invite link so friends can find their pattern too. We'll know they came from you.
          </p>
          <p className="mt-3 rounded-xl bg-secondary px-4 py-3 font-body text-sm break-all" data-testid="invite-link">{link}</p>
          <Button onClick={copy} variant="outline" className="mt-3 w-full rounded-full h-12 font-body font-semibold">
            <Copy className="w-4 h-4 mr-2" /> Copy invite link
          </Button>
        </>
      )}
      {note && <p className="mt-2 font-body text-sm text-muted-foreground" aria-live="polite">{note}</p>}
    </section>
  );
};

export default Waitlist;
