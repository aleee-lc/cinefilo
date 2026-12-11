import { BadRequestException } from '@nestjs/common';

export function optionalQueryString(value: unknown, name: string): string | undefined {
  if (value === undefined) return undefined;
  if (typeof value !== 'string') {
    throw new BadRequestException(`El parámetro '${name}' debe aparecer una sola vez.`);
  }
  return value;
}
