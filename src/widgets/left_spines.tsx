import { renderWidget } from '@remnote/plugin-sdk';
import { SpineShelfView } from '../lib/SpineShelfView';

function LeftSpinesWidget() {
  return <SpineShelfView side="left" />;
}

renderWidget(LeftSpinesWidget);
