export interface FeedbackFormConfig {
  formId: string;
  formResponseUrl: string;
  formViewUrl: string;
  formEditUrl: string;
  responsesSheetId: string;
  responsesSheetGid: string;
  feedbackFolderId: string;
  fields: {
    reviewer: string;
    topic: string;
    targetRef: string;
    message: string;
  };
  topics: Array<{ value: string; label: string }>;
}

export const FEEDBACK_CONFIG: FeedbackFormConfig = {
  formId: '1i0u3LyQkxLuJp1soKB6Z6qstF2LdZbWiNlv-99eq2-E',
  formResponseUrl:
    'https://docs.google.com/forms/d/e/1FAIpQLSepXBtJP0fGZglo7FmogsSwjWXE6nVB6EBulFS1dVnd7RjJPw/formResponse',
  formViewUrl:
    'https://docs.google.com/forms/d/e/1FAIpQLSepXBtJP0fGZglo7FmogsSwjWXE6nVB6EBulFS1dVnd7RjJPw/viewform',
  formEditUrl:
    'https://docs.google.com/forms/d/1i0u3LyQkxLuJp1soKB6Z6qstF2LdZbWiNlv-99eq2-E/edit',
  responsesSheetId: '1IbJy-6_3gn4i6FQyCgq48rT3tcoWZ7IagQdvAcGD9Fs',
  responsesSheetGid: '221671193',
  feedbackFolderId: '19R2WcOheEcq3dLjEcfE7b-c9LYXujTYR',
  fields: {
    reviewer: 'entry.672700060',
    topic: 'entry.355326326',
    targetRef: 'entry.1103700365',
    message: 'entry.250417509',
  },
  topics: [
    { value: 'General / Overall', label: 'General' },
    { value: '60 fps Blocking, Scale & Camera Staging', label: 'Blocking & Camera' },
    { value: 'Cycles OptiX Performance on an 8 GB Laptop GPU', label: 'Render Performance' },
    { value: 'Procedural Geometry Nodes & Stylization', label: 'Geometry Nodes & FX' },
    { value: 'Open R&D: Forms & Lookdev Integration', label: 'Lookdev' },
    { value: 'Music, Audio & Timing', label: 'Music & Timing' },
    { value: 'Specific Sequence or Shot', label: 'Sequence or Shot' },
  ],
};

export function getFeedbackTopicLabel(value: string): string {
  return FEEDBACK_CONFIG.topics.find((topic) => topic.value === value)?.label ?? value;
}

export function getFeedbackSheetPreviewUrl(): string {
  return `https://docs.google.com/spreadsheets/d/${FEEDBACK_CONFIG.responsesSheetId}/preview?gid=${FEEDBACK_CONFIG.responsesSheetGid}`;
}

export function getFeedbackSheetEditUrl(): string {
  return `https://docs.google.com/spreadsheets/d/${FEEDBACK_CONFIG.responsesSheetId}/edit#gid=${FEEDBACK_CONFIG.responsesSheetGid}`;
}

export function getFeedbackFormResponsesUrl(): string {
  return `${FEEDBACK_CONFIG.formEditUrl}#responses`;
}

export function getFeedbackFolderUrl(): string {
  return `https://drive.google.com/drive/folders/${FEEDBACK_CONFIG.feedbackFolderId}`;
}
