import {renderEpochSheet} from './helpers/epoch-sheet.mjs'

await renderEpochSheet(process.env.PUBLIC_EPOCH_OUT||'build/public-epochs/styles.jpg')
