import { Tests } from "rive/test";
import { near } from "./helpers";
import { Input, KEY_A, KEY_D, KEY_RIGHT, KEY_SHIFT_LEFT, KEY_SPACE, KEY_UP, KEY_W } from "../game/input";

export class InputTests extends Tests {
    override run(): void {
        group("keyboard", () => {
            test("two keys make a diagonal no faster than one", (expect) => {
                let input = new Input();
                input.key(KEY_W, true);
                input.key(KEY_RIGHT, true);
                near(expect, input.moveX(), Math.SQRT1_2);
                near(expect, input.moveY(), -Math.SQRT1_2);
                input.key(KEY_W, false);
                near(expect, input.moveX(), 1);
                near(expect, input.moveY(), 0);
            });
            test("opposite keys cancel", (expect) => {
                let input = new Input();
                input.key(KEY_A, true);
                input.key(KEY_D, true);
                near(expect, input.moveX(), 0);
            });
            test("space and shift boost", (expect) => {
                let input = new Input();
                expect.that(input.boosting()).is(false);
                input.key(KEY_SPACE, true);
                expect.that(input.boosting()).is(true);
                input.key(KEY_SPACE, false);
                input.key(KEY_SHIFT_LEFT, true);
                expect.that(input.boosting()).is(true);
            });
        });
        group("touch", () => {
            test("joystick has a dead zone and a maximum", (expect) => {
                let input = new Input();
                input.press(1, 100, 100, false);
                input.move(1, 105, 100);
                near(expect, input.moveX(), 0);
                input.move(1, 132, 100);
                near(expect, input.moveX(), 0.5);
                input.move(1, 400, 100);
                near(expect, input.moveX(), 1);
            });
            test("a second finger on nitro leaves the joystick alone", (expect) => {
                let input = new Input();
                input.press(1, 100, 100, false);
                input.move(1, 100, 164);
                input.press(2, 700, 500, true);
                expect.that(input.boosting()).is(true);
                input.move(2, 10, 10);
                near(expect, input.moveY(), 1);
                input.release(2);
                expect.that(input.boosting()).is(false);
                near(expect, input.moveY(), 1);
                input.release(1);
                near(expect, input.moveY(), 0);
            });
            test("a finger that is not down cannot steer", (expect) => {
                let input = new Input();
                input.press(1, 100, 100, false);
                input.release(1);
                input.move(1, 300, 100);
                near(expect, input.moveX(), 0);
            });
            test("reset lets go of everything", (expect) => {
                let input = new Input();
                input.key(KEY_UP, true);
                input.key(KEY_SPACE, true);
                input.press(1, 0, 0, false);
                input.move(1, 90, 0);
                input.reset();
                near(expect, input.moveX(), 0);
                near(expect, input.moveY(), 0);
                expect.that(input.boosting()).is(false);
            });
        });
    }
}
