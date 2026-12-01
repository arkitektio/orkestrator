import {describe, expect, it} from 'vitest';
import {localsOf} from './useBlokEntryMemory';

describe('localsOf', () => {
  it('reads every local the runtime holds, by runtime id, and nothing else', () => {
    expect(
      localsOf({
        $locals: {
          query: 'cells',
          [encodeURIComponent('row@7')]: true,
        },
        queries: {list: {data: []}},
      }),
    ).toEqual({query: 'cells', 'row@7': true});
  });

  it('is empty before any local was written', () => {
    expect(localsOf({})).toEqual({});
    expect(localsOf(null)).toEqual({});
  });
});
