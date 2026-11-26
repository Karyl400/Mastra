import { defineDynamic } from 'eve';
import { defineInstructions } from 'eve/instructions';

import { DISPLAY_TIMEZONE, frenchDayLabel } from '../../../../../../src/shared/french-datetime';

export default defineDynamic(() =>
  defineInstructions({
    content: `Nous sommes le ${frenchDayLabel(new Date())}, fuseau ${DISPLAY_TIMEZONE}.`,
  }),
);
