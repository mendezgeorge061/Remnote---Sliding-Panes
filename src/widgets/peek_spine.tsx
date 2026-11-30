import { renderWidget } from '@remnote/plugin-sdk';
import { SpineShelfView } from '../lib/SpineShelfView';

function PeekSpineWidget() {
  return <SpineShelfView side="peek" />;
}

renderWidget(PeekSpineWidget);
