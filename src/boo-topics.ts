// Every topic a player can ask Boo about, with a short example. The example is also the button when Boo is not sure.
export const TOPICS = {
  job_all: 'What is my job?', job_attack: 'What do I do on attack?', job_defence: 'What do I do on defence?', my_site: 'Which site do I hold?', my_agent: 'Which agent do I play?',
  am_i_first: 'Do I go in first?', who_trades_me: 'Who trades me?', who_do_i_trade: 'Who do I trade?', alone: 'Am I alone on my site?',
  my_smoke: 'Where do I smoke?', my_ability: 'When do I use my ability?', read_me: 'What can they read about me?', my_practice: 'What do I practise?',
  who_first: 'Who of us goes in first?', mate_job: 'What does a teammate do?', who_holds_site: 'Who holds a site?', everyone: 'Where is everyone on defence?',
  who_leads: 'Who leads each call?', read_us: 'What can they read about us?',
  plan_short: 'What is the plan?', call_n: 'What is call 1?', our_site: 'Which site do we go to?', can_we_go: 'Can we go to another site?',
  site_full: 'What if the site is full?', call_failed: 'What if our call fails?', not_come: 'What if it does not come?', against_ability: 'What do we do against their ability?',
  they_plant: 'Where do they plant?', they_speed: 'How fast are they?', they_op: 'Who has the Operator?', against_op: 'What do we do against the Operator?',
  their_team: 'Who is in their team?', their_type: 'Who is their sentinel?', foe_does: 'What does one of their players do?', foe_ability: 'Where do they use an ability?',
  at_site: 'What is waiting at a site?', mid: 'What about the middle?', watch_for: 'What do I watch out for?', their_money: 'What do they buy after a loss?',
  their_pistol: 'What do they do in the pistol?', weak_site: 'Which site is weak?', fake_lurk: 'Do they fake or flank?',
  they_rush: 'They rush my site. What do I do?', rotate: 'Do I leave my site?', they_planted: 'They planted. What now?', we_planted: 'We planted. What now?',
  how_they_retake: 'How do they retake?', numbers: 'We are four against five. What now?', mate_dead: 'What if a teammate dies?', late_round: 'There is no time left. What now?',
  our_money: 'What do we do on a save round?', lost_pistol: 'What if we lose the pistol?',
  evidence: 'How do you know that?', live_now: 'Where are they now?', predict: 'Will we win?', coach_said: 'What did the coach say?', feelings: 'I am nervous.',
  settings: 'Help with my aim.', hello: 'Hi Boo!', off_topic: 'Something else', worked: 'It worked.', failed: 'It did not work.', undo: 'Take that back.',
  score: 'How many tries so far?', next: 'Next try.',
  last_result: 'Did we beat them last time?', plan_b: 'What is plan B?', nobody_calls: 'What if nobody makes a call?', one_thing: 'What is the most important thing?',
  what_is_it: 'What does an ability do?', who_helps_me: 'Who flashes or smokes for me?', which_first: 'Which ability first?', not_counted: 'What do you not count?',
  our_risk: 'What is the weak point of our plan?', avoid: 'What should I not do?', why_call: 'Why this call?', check_call: 'How do we test the call?', spike_who: 'Who carries the spike?',
  my_way: 'Which way do I go in?', they_come: 'Which way do they come?', they_push: 'Where are they early in the round?', round_start: 'What do I do at the start of the round?',
  my_pistol: 'What do I do in the pistol round?', our_lurk: 'Who watches our back?', real_or_fake: 'Do we fake or really go?', nobody_there: 'What if we meet nobody?',
  game_fact: 'How long does a defuse take?', they_ult: 'They have ultimates. What now?', keep_dying: 'I keep dying at the same place.', tool_lost: 'What if they break my ability?',
  help_late: 'What if the smoke or flash is late?', my_move: 'Do I dash or teleport in?', info_or_hold: 'Do I look for them or stay back?', agent_change: 'Do they change agents?',
  mate_alone: 'What if a teammate goes in alone?', target: 'Which of them do we go for?',
  rotate_way: 'Which way do I rotate?', their_setup: 'How do they spread on defence?', once_inside: 'I am on the site. Where do I look?',
  their_side: 'What do they do on defence?', what_buy: 'What do I buy?', comms: 'What do I say to the team?',
  my_ult: 'When do I use my ultimate?', tool_where: 'Where do I put my ability?', tool_choice: 'What is my ability best for?', may_lurk: 'Can I lurk?', first_kill: 'We got the first kill. What now?',
  no_tools: 'I have no abilities left. What now?', far_behind: 'We are far behind. What do we change?', pistol_won: 'We won the pistol. What now?', their_opener: 'Who opens for them?',
  their_site: 'Which site do they attack most?', help_comes: 'Who comes to help me?', we_plant: 'Where do we plant?', hardest_job: 'Who has the hardest job?', team_talk: 'What do I say before the match?',
  is_fake: 'How do I know it is a fake?', seen_setup: 'They saw my setup. Do I change it?'
} as const;
export type Topic = keyof typeof TOPICS;
/** Not offered as a button: they are no questions. */
export const NO_BUTTON = new Set<Topic>(['live_now', 'predict', 'coach_said', 'feelings', 'settings', 'hello', 'off_topic', 'worked', 'failed', 'undo', 'next', 'score']);
