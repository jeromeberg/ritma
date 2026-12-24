export const eventTrigger = (pluginId: string, event: string) => `${pluginId}/${event}`;

export function describeTrigger(trigger: string, plugins: { id: string; name: string }[]): string {
  const [pluginId, event] = trigger.split("/");
  const plugin = plugins.find(({ id }) => id === pluginId);
  return `When ${plugin?.name ?? pluginId} reports: ${event}`;
}
