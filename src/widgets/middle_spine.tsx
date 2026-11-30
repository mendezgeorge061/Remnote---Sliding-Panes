import { renderWidget } from '@remnote/plugin-sdk';
import { SpineShelfView } from '../lib/SpineShelfView';

function MiddleSpineWidget() {
  return <SpineShelfView side="middle" />;
}

renderWidget(MiddleSpineWidget);
