export type BackdropKey =
  | 'boardroom'
  | 'open_office'
  | 'coffee_lounge'
  | 'hospital'
  | 'auditorium';

export type Expression =
  | 'neutral'
  | 'happy'
  | 'concerned'
  | 'surprised'
  | 'determined'
  | 'frustrated';

export type HairStyle =
  | 'short_crop'
  | 'side_part'
  | 'curly_afro'
  | 'bob_cut'
  | 'long_wavy'
  | 'updo_bun'
  | 'textured_waves'
  | 'undercut';

export type OutfitStyle =
  | 'blazer'
  | 'crewneck'
  | 'vest'
  | 'clinical_coat'
  | 'turtleneck';

export type EyewearStyle = 'none' | 'classic' | 'round' | 'rimless';

export interface AvatarAppearance {
  skinTone: string;
  hairStyle: HairStyle;
  hairColor: string;
  outfitStyle: OutfitStyle;
  outfitColor: string;
  eyewear: EyewearStyle;
  customImageUrl?: string;
  expressionImages?: Partial<Record<Expression, string>>;
}

export interface PlayerProfile extends AvatarAppearance {
  name: string;
  role: string;
}

export interface ScenarioNPC {
  id: string;
  name: string;
  role: string;
  bio: string;
  initialTrust?: number;
  avatar: AvatarAppearance;
}

export interface DialogueBeat {
  id?: string;
  speakerId: string; // 'player' | 'narrator' | npc.id
  expression: Expression;
  text: string;
}

export interface RelationshipImpact {
  npcId: string;
  delta: number;
  reason: string;
}

export interface StoryChoice {
  id: string;
  label: string;
  approachLabel: string;
  isCorrect: boolean;
  feedback: string;
  characterReactions?: Record<string, Expression>;
  relationshipImpacts?: RelationshipImpact[];
  nextNodeId: string;
}

export interface StageCharacterTransform {
  x: number; // 0 to 100 percent across stage width
  y: number; // -15 to 80 percent from bottom of stage
  scale: number; // 40 to 200 percent size
}

export interface StoryNode {
  id: string;
  chapterLabel: string;
  setting: BackdropKey;
  customBackdropUrl?: string;
  backdropFit?: 'cover' | 'contain';
  backdropScale?: number; // 50 to 200 percent
  backdropPosX?: number; // 0 to 100 percent
  backdropPosY?: number; // 0 to 100 percent
  stageNpcIds: string[];
  includePlayerOnStage?: boolean;
  characterTransforms?: Record<string, StageCharacterTransform>;
  pointsOverride?: number;
  dialogue: DialogueBeat[];
  isEnding?: boolean;
  endingTitle?: string;
  endingOutcomeType?: 'optimal' | 'mixed' | 'strained';
  endingSummary?: string;
  choices?: StoryChoice[];
}

export function getCharacterStageTransform(
  node: Pick<StoryNode, 'characterTransforms' | 'stageNpcIds'> | undefined,
  charKey: string
): StageCharacterTransform {
  const saved = node?.characterTransforms?.[charKey];
  if (saved) {
    return {
      x: typeof saved.x === 'number' ? saved.x : 50,
      y: typeof saved.y === 'number' ? saved.y : 6,
      scale: typeof saved.scale === 'number' ? saved.scale : 100,
    };
  }
  if (charKey === 'player') {
    return { x: 20, y: 6, scale: 100 };
  }
  const npcIds = node?.stageNpcIds || [];
  const idx = npcIds.indexOf(charKey);
  if (npcIds.length > 1) {
    return { x: idx === 0 ? 64 : 84, y: 6, scale: 100 };
  }
  return { x: 80, y: 6, scale: 100 };
}

export type CertificateFieldKey =
  | 'playerName'
  | 'scenarioTopic'
  | 'totalPoints'
  | 'correctAnswers'
  | 'accuracy'
  | 'endingTitle'
  | 'completedDate';

export interface CertificateFieldPlacement {
  key: CertificateFieldKey;
  label: string;
  enabled: boolean;
  x: number; // 0..100 percentage across certificate width
  y: number; // 0..100 percentage down certificate height
  fontSize: 'sm' | 'md' | 'lg' | 'xl';
  fontFamily?: string;
  color: string;
}

export interface CertificateConfig {
  enabled: boolean;
  templateImageUrl?: string;
  titleText: string;
  subtitleText: string;
  titleFontFamily?: string;
  fields: CertificateFieldPlacement[];
}

export interface Scenario {
  id: string;
  topic: string;
  description: string;
  timed: boolean;
  secondsPerDecision: number;
  pointsPerCorrect: number;
  createdAt?: string;
  playerCharacter?: PlayerProfile;
  npcs: ScenarioNPC[];
  startNodeId: string;
  nodeOrder: string[];
  nodes: Record<string, StoryNode>;
  certificate?: CertificateConfig;
}

export interface DecisionRecord {
  nodeId: string;
  chapterLabel: string;
  choiceId: string;
  choiceLabel: string;
  approachLabel: string;
  isCorrect: boolean;
  timedOut: boolean;
  pointsEarned: number;
  feedback: string;
}

export interface CompletedRun {
  id: string;
  scenarioId: string;
  scenarioTopic: string;
  playerName: string;
  playerRole: string;
  completedAt: string;
  totalPoints: number;
  maxPossiblePoints: number;
  correctCount: number;
  totalDecisions: number;
  endingTitle: string;
  endingOutcomeType: 'optimal' | 'mixed' | 'strained';
  decisions: DecisionRecord[];
}

export interface ParticipantResult {
  id: string;
  playerName: string;
  playerRole: string;
  status?: 'playing' | 'completed';
  currentSceneLabel?: string;
  totalPoints: number;
  maxPossiblePoints: number;
  correctCount: number;
  totalDecisions: number;
  endingTitle: string;
  completedAt: string;
  decisions?: DecisionRecord[];
}

export interface HostedSession {
  code: string;
  scenario: Scenario;
  createdAt: string;
  isActive?: boolean;
  expiresAt?: string;
  participants: ParticipantResult[];
}
