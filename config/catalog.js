// The same service labels are used in the form, API and saved enquiries.
export const catalog = [
  {
    slug: 'ac-repair-mumbai',
    name: 'Air Conditioner Repair',
    short: 'AC',
    heading: 'AC repair',
    intro:
      'Get help with a split or window AC that blows warm air, drips indoors or cuts out after a few minutes.',
    issues: ['Not cooling', 'Water leaking', 'Unusual noise', 'AC servicing'],
    question: 'Do I need a gas refill?',
    answer:
      'Weak airflow and warm air can have different causes. Ask the technician to check the filters, coils and possible leaks before agreeing to a refill.',
    tip: 'Mention the AC type, capacity and whether the outdoor unit is accessible.',
  },
  {
    slug: 'refrigerator-repair-mumbai',
    name: 'Refrigerator Repair',
    short: 'Refrigerator',
    heading: 'Refrigerator repair',
    intro:
      'Arrange a home inspection for a single-door, double-door or side-by-side fridge with uneven cooling, ice build-up or leaks.',
    issues: ['Not cooling', 'Too much ice', 'Water leaking', 'Clicking noise'],
    question: 'Why is the freezer cold but the fridge warm?',
    answer:
      'Airflow, frost build-up and fan issues can affect one compartment more than the other. Tell us which section is warm so we can plan the inspection.',
    tip: 'Share the number of doors and whether the freezer still works.',
  },
  {
    slug: 'washing-machine-repair-mumbai',
    name: 'Washing Machine Repair',
    short: 'Washing machine',
    heading: 'Washing machine repair',
    intro:
      'Request a visit for a front-load, top-load or semi-automatic washer that stops mid-cycle, leaks or leaves clothes soaking wet.',
    issues: ['Won’t spin', 'Not draining', 'Water leaking', 'Error code'],
    question: 'What if the machine stops halfway through a wash?',
    answer:
      'Tell us whether it stops during filling, washing, draining or spinning. A photo of the display can help us identify the model and error code.',
    tip: 'Include the loading type, capacity and any error shown on the panel.',
  },
  {
    slug: 'microwave-repair-mumbai',
    name: 'Microwave Oven Repair',
    short: 'Microwave',
    heading: 'Microwave repair',
    intro:
      'Tell us about a solo, grill or convection microwave with a faulty keypad, a stuck turntable or food that stays cold.',
    issues: ['Not heating', 'Plate won’t turn', 'Keypad fault', 'No power'],
    question: 'Can I get a quote for a microwave that runs but does not heat?',
    answer:
      'Share the model number and describe what happens when the timer starts. The technician needs to check the fault before quoting for parts.',
    tip: 'A photo of the model label is helpful. Leave the casing closed.',
  },
  {
    slug: 'geyser-repair-mumbai',
    name: 'Geyser Repair',
    short: 'Geyser',
    heading: 'Geyser repair',
    intro:
      'Arrange an inspection for an instant or storage water heater with inconsistent hot water, slow heating or a visible leak.',
    issues: ['No hot water', 'Slow heating', 'Water leaking', 'Power trips'],
    question: 'What affects the cost of a geyser repair?',
    answer:
      'The heater type, tank capacity and whether the fault involves a seal, heating element or thermostat affect the estimate.',
    tip: 'Tell us the capacity in litres and whether the unit is instant or storage.',
  },
  {
    slug: 'water-purifier-repair-mumbai',
    name: 'RO Water Purifier',
    short: 'Water purifier',
    heading: 'Water purifier repair',
    intro:
      'Book an RO purifier inspection for slow filling, water leaks, filter replacement or a pump that keeps running.',
    issues: ['Slow flow', 'Water leaking', 'Filter change', 'Pump problem'],
    question: 'Can I request routine filter service?',
    answer:
      'Yes. Select filter change and share the model and approximate date of your last service. Ask which filters are included in the quote.',
    tip: 'Include the model and the date of the last filter change if you know it.',
  },
  {
    slug: 'annual-maintenance-contract',
    name: 'Annual maintenance plan',
    short: 'Maintenance',
    heading: 'Annual maintenance plans',
    intro:
      'Plan routine care for appliances at home, in a housing society or at work. Request a written quote based on your equipment and service schedule.',
    issues: ['Home plan', 'Housing society', 'Office or shop', 'Renewal'],
    question: 'What does a maintenance quote include?',
    answer:
      'Ask for the visit schedule, response times, labour coverage and parts exclusions in writing. Confirm the total annual cost before enrolling.',
    tip: 'Include the appliance types, quantities and preferred service frequency.',
  },
];
export const pages = [
  ...catalog,
  {
    ...catalog[0],
    slug: 'ac-repair-andheri-west',
    area: 'Andheri West',
    intro:
      'Our base is on Gilbert Hill Road in Andheri West. Send your nearest landmark and AC type to check home visit availability in your building.',
    question: 'Can you arrange access for an outdoor unit in my society?',
    answer:
      'Tell us about building entry hours, service lift access and the location of the outdoor unit when requesting a visit. We will confirm what access is needed.',
  },
  {
    ...catalog[2],
    slug: 'washing-machine-repair-andheri-west',
    area: 'Andheri West',
    intro:
      'Request a local washer repair visit from our Andheri West team. Include a nearby landmark, your preferred time and the cycle that is giving trouble.',
    question: 'Can I request a visit around my society’s service hours?',
    answer:
      'Yes. Add the permitted hours to your request. We will call to confirm a suitable time before the technician visits.',
  },
];
export const channels = [
  'Direct / unknown',
  'Google search',
  'Google Maps',
  'Google Ads',
  'WhatsApp',
  'Instagram',
  'Facebook',
  'Referral',
];
