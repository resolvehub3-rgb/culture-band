import { Router } from 'express';
import { getPrimaryOrganizationId, getSupabaseAdmin } from '../supabaseAdmin';
import { ConciergeMessage, runAiBookingConcierge } from '../services/aiConcierge';

export const aiRouter = Router();

aiRouter.post('/chat', async (req, res) => {
  if (!process.env.GEMINI_API_KEY) {
    return res.status(503).json({
      error: 'AI Booking Concierge requires GEMINI_API_KEY to be configured on the server.',
    });
  }

  const message = String(req.body?.message || '').trim();
  const history = Array.isArray(req.body?.history) ? (req.body.history as ConciergeMessage[]) : [];
  const sessionToken = req.body?.sessionToken ? String(req.body.sessionToken) : null;

  if (!message) {
    return res.status(400).json({ error: 'Message text is required.' });
  }

  const admin = getSupabaseAdmin();
  const orgId = admin ? await getPrimaryOrganizationId(admin) : null;

  try {
    const result = await runAiBookingConcierge(admin, {
      organizationId: orgId,
      history,
      userMessage: message,
    });

    // Persist session audit trail when Supabase is configured
    if (admin && orgId && sessionToken) {
      let { data: convo } = await admin
        .from('ai_conversations')
        .select('id')
        .eq('session_token', sessionToken)
        .maybeSingle();

      if (!convo) {
        const { data: created } = await admin
          .from('ai_conversations')
          .insert({
            organization_id: orgId,
            session_token: sessionToken,
          })
          .select('id')
          .single();
        convo = created;
      }

      if (convo?.id) {
        await admin.from('ai_messages').insert([
          { conversation_id: convo.id, role: 'user', content: message },
          {
            conversation_id: convo.id,
            role: 'assistant',
            content: result.reply,
            metadata: result.bookingPreview ? { bookingPreview: result.bookingPreview } : null,
          },
        ]);
      }
    }

    res.json(result);
  } catch (err) {
    console.error('AI concierge error:', err);
    res.status(500).json({
      error: err instanceof Error ? err.message : 'Unable to process AI concierge request.',
    });
  }
});
