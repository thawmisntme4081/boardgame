// Each card type's banner colors: the cards and the buildings in the opponents column.
import type { CardType } from '@factories/rules';

export const TYPE_BANNERS: Record<CardType, string> = {
  production: 'bg-ff-production text-white',
  utility: 'bg-ff-utility text-ff-ink',
  training: 'bg-ff-training text-white',
  special: 'bg-ff-special text-white',
  monument: 'bg-ff-monument text-white',
};
