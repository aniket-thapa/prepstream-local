const collator = new Intl.Collator(undefined, {
  numeric: true,
  sensitivity: 'base',
});

export function naturalCompare(a: string, b: string): number {
  return collator.compare(a, b);
}

export function naturalSort<T>(items: T[], getName: (item: T) => string): T[] {
  return [...items].sort((a, b) => naturalCompare(getName(a), getName(b)));
}
