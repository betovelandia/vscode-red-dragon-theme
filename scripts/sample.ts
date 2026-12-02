// Red Dragon theme preview
import { EventEmitter } from "events";

interface Rider {
  name: string;
  level: number;
  mounted: boolean;
}

type DragonBreath = "fire" | "ice" | "lightning";

/**
 * Represents a dragon that can be ridden and can breathe elements.
 */
class Dragon extends EventEmitter {
  private readonly breath: DragonBreath;
  public rider?: Rider;

  constructor(breath: DragonBreath = "fire") {
    super();
    this.breath = breath;
  }

  @bind
  public roar(volume: number = 100): string {
    if (volume > 80) {
      return `🔥 ROAR! (${this.breath})`;
    }
    return "...a quiet growl.";
  }

  public mount(rider: Rider): void {
    this.rider = { ...rider, mounted: true };
    this.emit("mounted", this.rider);
  }
}

function bind(_target: any, _key: string, descriptor: PropertyDescriptor) {
  return descriptor;
}

const dragon = new Dragon("lightning");
dragon.mount({ name: "Alberto", level: 42, mounted: false });
console.log(dragon.roar(95));
