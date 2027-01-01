/**
 * Extensible Plugin Registry for coDY Bot.
 * Plugins can intercept slash commands, enrich RAG context, or provide direct structured answers.
 */
export class PluginRegistry {
  constructor() {
    this.plugins = [];
  }

  register(plugin) {
    if (!plugin?.name || typeof plugin.execute !== 'function') {
      throw new Error('Invalid plugin definition: requires name and execute()');
    }
    this.plugins.push({
      enabled: true,
      priority: 100,
      ...plugin
    });
    this.plugins.sort((a, b) => a.priority - b.priority);
    return this;
  }

  list() {
    return this.plugins.map(p => ({
      name: p.name,
      description: p.description || '',
      version: p.version || '1.0.0',
      triggers: p.triggers || [],
      enabled: p.enabled
    }));
  }

  async run(query, ctx) {
    for (const plugin of this.plugins) {
      if (!plugin.enabled) continue;
      if (typeof plugin.match === 'function' && !plugin.match(query, ctx)) {
        continue;
      }
      const result = await plugin.execute(query, ctx);
      if (result) {
        return { plugin: plugin.name, ...result };
      }
    }
    return null;
  }
}
