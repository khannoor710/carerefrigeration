import { WhyChooseUsPoint } from './types';
import { BoltIcon } from './components/icons/BoltIcon';
import { ShieldCheckIcon } from './components/icons/ShieldCheckIcon';
import { CogIcon } from './components/icons/CogIcon';
export const WHY_CHOOSE_US_POINTS: WhyChooseUsPoint[] = [
  {
    icon: BoltIcon,
    title: 'Local service',
    description:
      'Based in Andheri West, we arrange appliance visits across Mumbai, including on Sundays.',
  },
  {
    icon: ShieldCheckIcon,
    title: 'Clear estimates',
    description: 'Discuss parts and labour with the technician before you agree to the repair.',
  },
  {
    icon: CogIcon,
    title: 'A reference for every request',
    description:
      'Keep your request number handy when calling about a visit or following up on a repair.',
  },
];
