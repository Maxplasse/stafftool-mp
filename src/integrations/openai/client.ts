import OpenAI from 'openai';

// Don't initialize OpenAI client directly in the browser
// Instead use fetch to communicate with our backend proxy

// Assistant ID from environment or hardcoded
const ASSISTANT_ID = import.meta.env.VITE_OPENAI_ASSISTANT_ID || 'asst_nQKuFZgEh1K87P3jAo60u46G';

// Increased timeout to 2 minutes (120 seconds)
const ASSISTANT_TIMEOUT_MS = 120000;

/**
 * Extract text content from message content
 */
function extractTextFromMessageContent(content: any[]): string {
  if (!content || !Array.isArray(content)) {
    return '';
  }
  
  return content
    .map(item => {
      if (item.type === 'text') {
        return item.text?.value || '';
      }
      return '';
    })
    .join('\n')
    .trim();
}

/**
 * Send mission feedback to OpenAI Assistant through our backend proxy
 */
export async function sendFeedbackToAssistant(missionData: {
  missionName: string;
  attachments?: string[];
  feedbackContent: string;
  rating: number;
}) {
  try {
    console.log('Sending feedback to OpenAI Assistant:', missionData);
    
    // Instead of calling OpenAI directly, we'll use our proxy endpoint
    const response = await fetch('/api/openai/generate-rex', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        missionName: missionData.missionName,
        attachments: missionData.attachments || [],
        feedbackContent: missionData.feedbackContent,
        rating: missionData.rating
      }),
    });

    if (!response.ok) {
      const errorData = await response.json().catch(() => ({}));
      console.error('Error response from server:', errorData);
      throw new Error(`Server error: ${response.status} ${response.statusText}`);
    }

    const result = await response.json();
    console.log('Response received from server:', result);

    return {
      threadId: result.threadId || '',
      runId: result.runId || '',
      response: result.response || "L'assistant a généré une réponse vide.",
      success: result.success || false
    };
  } catch (error) {
    console.error('Error communicating with OpenAI Assistant:', error);
    return {
      threadId: '',
      runId: '',
      response: "Une erreur est survenue lors de la communication avec l'assistant OpenAI. Votre feedback a été enregistré.",
      success: false
    };
  }
}

export default OpenAI; 