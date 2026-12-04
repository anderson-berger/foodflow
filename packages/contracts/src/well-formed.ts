/** Metade solta de um par substituto: o jsonb do Postgres recusa. */
export const isWellFormed = (value: string): boolean => !/\p{Surrogate}/u.test(value);
