import { serve } from 'https://deno.land/std@0.177.0/http/server.ts'
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'
import { corsHeaders } from './_shared/cors.ts'

const SLACK_BOT_TOKEN = Deno.env.get('SLACK_BOT_TOKEN');
const SUPABASE_URL = Deno.env.get('SUPABASE_URL');
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');

// Function to format dates for display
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

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  try {
    const supabaseAdmin = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);

    // 1. Get today's date (at midnight for clean comparison)
    const today = new Date();
    today.setUTCHours(0, 0, 0, 0);
    const todayString = today.toISOString().split('T')[0]; // Format to 'YYYY-MM-DD'

    // 2. Find upcoming missions that haven't had a reminder sent yet
    const { data: missions, error: missionsError } = await supabaseAdmin
      .from('missions')
      .select('id, label, end_date, responsable_id, manager_id')
      .eq('feedback_reminder_sent', false)
      .gte('end_date', todayString); // Only fetch missions ending today or in the future

    if (missionsError) {
      throw new Error(`Error fetching missions: ${missionsError.message}`);
    }

    if (!missions || missions.length === 0) {
      return new Response(JSON.stringify({ message: 'No missions need a reminder today.' }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        status: 200,
      });
    }

    // 3. Process each mission
    for (const mission of missions) {
      // Calculate the reminder date (5 days before end_date)
      const reminderDate = new Date(mission.end_date);
      reminderDate.setDate(reminderDate.getDate() - 5);
      
      // Adjust if it falls on a weekend
      const dayOfWeek = reminderDate.getDay(); // Sunday = 0, Saturday = 6
      if (dayOfWeek === 6) { // If Saturday
        reminderDate.setDate(reminderDate.getDate() + 2); // Move to Monday
      } else if (dayOfWeek === 0) { // If Sunday
        reminderDate.setDate(reminderDate.getDate() + 1); // Move to Monday
      }
      
      reminderDate.setUTCHours(0, 0, 0, 0);

      // Check if today is the day to send the reminder
      if (today.getTime() !== reminderDate.getTime()) {
        continue; // Skip to the next mission
      }

      const userIdsToNotify = [mission.responsable_id, mission.manager_id].filter(Boolean);
      const uniqueUserIds = [...new Set(userIdsToNotify)];

      const { data: profiles, error: profilesError } = await supabaseAdmin
        .from('profiles')
        .select('id, full_name, slack_id')
        .in('id', uniqueUserIds);

      if (profilesError) {
        console.error(`Error fetching profiles for mission ${mission.label}: ${profilesError.message}`);
        continue; // Skip to the next mission
      }

      // 4. Send notifications
      for (const profile of profiles) {
        if (!profile.slack_id) {
          console.warn(`User ${profile.full_name} does not have a Slack ID. Skipping.`);
          continue;
        }

        const appEnv = Deno.env.get('APP_ENV') || 'production';
        const missionsPageUrl = appEnv === 'development'
          ? 'http://localhost:8080/missions'
          : 'https://digi.stafftool.fr/missions';

        const fallbackText = `Rappel : La mission "${mission.label}" se termine bientôt. Pensez au feedback client.`;
        
        const response = await fetch('https://slack.com/api/chat.postMessage', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${SLACK_BOT_TOKEN}`,
          },
          body: JSON.stringify({
            channel: profile.slack_id,
            text: fallbackText,
            blocks: [
              {
                "type": "header",
                "text": {
                  "type": "plain_text",
                  "text": "Rappel de fin de mission",
                  "emoji": true
                }
              },
              {
                "type": "section",
                "text": {
                  "type": "mrkdwn",
                  "text": `La mission *${mission.label}* se termine le *${formatDate(mission.end_date)}*.`
                }
              },
              {
                "type": "section",
                "text": {
                  "type": "mrkdwn",
                  "text": "N'oubliez pas de collecter le feedback du client ! 💬"
                }
              },
              {
                "type": "actions",
                "elements": [
                  {
                    "type": "button",
                    "text": {
                      "type": "plain_text",
                      "text": "Voir la mission",
                      "emoji": true
                    },
                    "style": "primary",
                    "url": missionsPageUrl
                  }
                ]
              }
            ]
          }),
        });

        const responseData = await response.json();
        if (!responseData.ok) {
          console.error(`Failed to send Slack notification to ${profile.full_name}: ${responseData.error}`);
        } else {
          console.log(`Successfully sent feedback reminder to ${profile.full_name} for mission ${mission.label}.`);
        }
      }

      // After sending, mark the reminder as sent for this mission
      const { error: updateError } = await supabaseAdmin
        .from('missions')
        .update({ feedback_reminder_sent: true })
        .eq('id', mission.id);

      if (updateError) {
        console.error(`Failed to mark reminder as sent for mission ${mission.label}: ${updateError.message}`);
      }
    }

    return new Response(JSON.stringify({ message: 'Mission reminders processed.' }), {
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