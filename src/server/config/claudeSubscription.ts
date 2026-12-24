const TOKEN_PREFIX = "sk-ant-oat";

export const isClaudeSubscriptionToken = (key: string | undefined): boolean => key?.startsWith(TOKEN_PREFIX) ?? false;
