import { renderWidget } from '@remnote/plugin-sdk';
import { SpineShelfView } from '../lib/SpineShelfView';

function RightSpinesWidget() {
  return <SpineShelfView side="right" />;
}

renderWidget(RightSpinesWidget);
