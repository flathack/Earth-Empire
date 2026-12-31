import {renderEpochSheet} from './helpers/epoch-sheet.mjs'

await renderEpochSheet(process.env.FARM_EPOCH_OUT||'build/farm-epochs/styles.jpg',true)
