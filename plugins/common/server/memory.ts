export type Memory<Value> = ReturnType<typeof createMemory<Value>>;

export function createMemory<Value>(limit: number) {
  const values = new Map<string, Value>();
  const set = (key: string, value: Value): Value => {
    values.delete(key);
    values.set(key, value);
    if (values.size > limit) values.delete(values.keys().next().value!);
    return value;
  };
  return {
    set,
    get(key: string): Value | undefined {
      const value = values.get(key);
      return value === undefined ? undefined : set(key, value);
    },
  };
}
