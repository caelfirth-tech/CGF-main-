type Action = { action_type?: string; value?: string | number };

function actionValue(actions: Action[] | undefined, type: string): number {
  if (!actions) return 0;
  const match = actions.find((action) => action.action_type === type);
  return match ? Number(match.value ?? 0) : 0;
}

/**
 * Instant Form and website leads only. Messaging starts are tracked separately
 * and never counted as leads. Overlapping Meta aliases are not summed.
 */
export function parseLeadActions(actions: Action[] | undefined): {
  leadsForm: number;
  leadsWebsite: number;
  messagingStarts: number;
} {
  const form =
    actionValue(actions, "leadgen.other") ||
    actionValue(actions, "onsite_conversion.lead_grouped");
  const website = actionValue(actions, "offsite_conversion.fb_pixel_lead");
  const messagingStarts = actionValue(actions, "onsite_conversion.messaging_conversation_started_7d");
  if (form + website > 0) {
    return { leadsForm: form, leadsWebsite: website, messagingStarts };
  }
  const combined = actionValue(actions, "lead");
  return { leadsForm: combined, leadsWebsite: 0, messagingStarts };
}
