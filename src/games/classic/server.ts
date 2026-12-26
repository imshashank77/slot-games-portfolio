import { Rng } from '../../core/Rng';
import { cheat, latency, rollUntil, wallet } from '../../core/util';
import { spinClassic, type ClassicResult } from './math';

export interface ClassicResponse extends ClassicResult {
  bet: number;
  free: boolean;
  fsLeft: number;
  fsTotal: number;
  fsWin: number;
  balance: number;
}

/**
 * Mock game server. In production this is a remote API: the client NEVER decides outcomes,
 * it only animates what the server returns. Free-spin state lives here, not in the view.
 */
export class ClassicServer {
  private rng = new Rng();
  private fsLeft = 0;
  private fsTotal = 0;
  private fsWin = 0;
  private fsBet = 0;

  async spin(bet: number): Promise<ClassicResponse> {
    await latency();
    const free = this.fsLeft > 0;
    if (free) {
      this.fsLeft--;
      bet = this.fsBet;
    } else {
      if (wallet.balance < bet) throw new Error('INSUFFICIENT_FUNDS');
      wallet.balance -= bet;
    }

    const roll = () => spinClassic(this.rng, bet, free);
    const r = cheat === 'feature' && !free ? rollUntil(roll, (x) => x.fsAwarded > 0)
      : cheat === 'bigwin' ? rollUntil(roll, (x) => x.totalWin >= bet * 25)
      : roll();
    if (r.fsAwarded) {
      if (!free) { this.fsBet = bet; this.fsTotal = 0; this.fsWin = 0; }
      this.fsLeft += r.fsAwarded;
      this.fsTotal += r.fsAwarded;
    }
    if (free) this.fsWin += r.totalWin;
    wallet.balance += r.totalWin;

    const res: ClassicResponse = { ...r, bet, free, fsLeft: this.fsLeft, fsTotal: this.fsTotal, fsWin: this.fsWin, balance: wallet.balance };
    if (free && this.fsLeft === 0) { this.fsTotal = 0; this.fsWin = 0; }
    return res;
  }
}
