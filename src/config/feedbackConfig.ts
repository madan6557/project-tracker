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
  topics: string[];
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
    'General / Overall',
    '60 fps Blocking, Scale & Camera Staging',
    'Cycles OptiX Performance on an 8 GB Laptop GPU',
    'Procedural Geometry Nodes & Stylization',
    'Open R&D: Forms & Lookdev Integration',
    'Music, Audio & Timing',
    'Specific Sequence or Shot',
  ],
};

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
