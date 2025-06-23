import { serve } from 'https://deno.land/std@0.177.0/http/server.ts';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { corsHeaders } from './_shared/cors.ts';

const SLACK_BOT_TOKEN = Deno.env.get('SLACK_BOT_TOKEN');

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  try {
    const { record: absence } = await req.json();
    
    if (!absence || absence.status !== 'pending') {
      return new Response(JSON.stringify({ message: 'No action needed for this absence status.' }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        status: 200,
      });
    }

    const supabaseAdmin = createClient(
      Deno.env.get('SUPABASE_URL') ?? '',
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '',
    );

    const { data: requesterProfile, error: requesterError } = await supabaseAdmin
      .from('profiles')
      .select('full_name')
      .eq('id', absence.user_id)
      .single();

    if (requesterError) throw new Error(`Error fetching requester profile: ${requesterError.message}`);

    const { data: managerProfiles, error: managerError } = await supabaseAdmin
      .from('profiles')
      .select('slack_id, full_name')
      .contains('managed', [absence.user_id]);

    if (managerError) {
      throw new Error(`Error fetching manager profiles: ${managerError.message}`);
    }

    if (!managerProfiles || managerProfiles.length === 0) {
      console.warn(`No manager found for user ${absence.user_id}.`);
      return new Response(JSON.stringify({ message: `No manager found for user ${absence.user_id}.` }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        status: 200,
      });
    }
    
    for (const managerProfile of managerProfiles) {
      if (!managerProfile.slack_id) {
        console.warn(`Manager ${managerProfile.full_name} for user ${absence.user_id} does not have a Slack ID. Skipping.`);
        continue;
      }

      const appEnv = Deno.env.get('APP_ENV') || 'production';
      const approvalPageUrl = appEnv === 'development'
        ? 'http://localhost:8080/approbation'
        : 'https://digi.stafftool.fr/approbation';

      const fallbackText = `Une nouvelle demande d'absence de ${requesterProfile.full_name} attend votre approbation.`;

      // Format dates for display
      const formatDate = (dateString: string) => {
        try {
          return new Date(dateString).toLocaleDateString('fr-FR', {
            day: '2-digit',
            month: '2-digit',
            year: 'numeric',
          });
        } catch (e) {
          return dateString; // Return original string if formatting fails
        }
      };
      
      const details = [
        `*Type :* ${absence.type || 'N/A'}`,
        `*Demandeur :* ${requesterProfile.full_name}`,
        `*Du :* ${formatDate(absence.start_date)}`,
        `*Au :* ${formatDate(absence.end_date)}`
      ];

      if (absence.reason) {
        details.push(`*Motif :* ${absence.reason}`);
      }

      const response = await fetch('https://slack.com/api/chat.postMessage', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${SLACK_BOT_TOKEN}`,
        },
        body: JSON.stringify({
          channel: managerProfile.slack_id,
          text: fallbackText, // Fallback for notifications
          blocks: [
            {
              "type": "header",
              "text": {
                "type": "plain_text",
                "text": "Nouvelle demande d'absence",
                "emoji": true
              }
            },
            {
              "type": "section",
              "text": {
                "type": "mrkdwn",
                "text": `Une demande de validation d'absence pour *${requesterProfile.full_name}* attend votre approbation.`
              }
            },
            {
			  "type": "divider"
			},
            {
              "type": "section",
              "text": {
                "type": "mrkdwn",
                "text": details.join('\n')
              }
            },
            {
			  "type": "divider"
			},
            {
              "type": "actions",
              "elements": [
                {
                  "type": "button",
                  "text": {
                    "type": "plain_text",
                    "text": "Voir les demandes",
                    "emoji": true
                  },
                  "style": "primary",
                  "url": approvalPageUrl
                }
              ]
            }
          ]
        }),
      });

      const responseData = await response.json();

      if (!responseData.ok) {
        console.error(`Failed to send Slack notification to ${managerProfile.full_name} (${managerProfile.slack_id}). Error: ${responseData.error}`);
      } else {
        console.log(`Successfully sent notification to manager ${managerProfile.full_name}`);
      }
    }

    return new Response(JSON.stringify({ message: 'Notifications processed' }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      status: 200,
    });

  } catch (error) {
    return new Response(JSON.stringify({ error: error.message }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      status: 500,
    });
  }
}); 