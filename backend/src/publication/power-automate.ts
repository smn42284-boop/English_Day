export interface PowerAutomateEnvironment {
  powerAutomateEnabled: boolean;
  POWER_AUTOMATE_URL: string;
  POWER_AUTOMATE_SECRET: string;
}

export interface PublicationTriggerPayload {
  eventId: string;
  contentId: string;
  category: 'WOD' | 'POD';
  content: string;
  definition: string;
  example: string;
  publishedAt: string;
}

export class PowerAutomatePublisher {
  constructor(private readonly env: PowerAutomateEnvironment) {}

  async trigger(payload: PublicationTriggerPayload): Promise<{ status:'disabled' | 'accepted' | 'failed'; error?: string }> {
    if (!this.env.powerAutomateEnabled || !this.env.POWER_AUTOMATE_URL) return { status:'disabled' };
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 8000);
      const response = await fetch(this.env.POWER_AUTOMATE_URL, {
        method:'POST',
        headers:{
          'content-type':'application/json',
          ...(this.env.POWER_AUTOMATE_SECRET ? { 'x-thrive-secret':this.env.POWER_AUTOMATE_SECRET } : {}),
        },
        body:JSON.stringify(payload),
        signal:controller.signal,
      });
      clearTimeout(timeout);
      if (!response.ok) return { status:'failed', error:`Power Automate responded ${response.status}` };
      return { status:'accepted' };
    } catch (error) {
      return { status:'failed', error:error instanceof Error ? error.message : 'Power Automate request failed' };
    }
  }
}
