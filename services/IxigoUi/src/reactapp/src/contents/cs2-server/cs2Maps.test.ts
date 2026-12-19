import { ICs2Map } from "../../services/cs2-maps/interfaces";
import { isMapCommand, mapCommand, mapPicture, sortMaps } from "./cs2Maps";

const palais: ICs2Map = { name: "Palais", map: "de_palais", workshop_id: "3257582863", picture: "3257582863.jpeg" };
const italy: ICs2Map = { name: "Italy", map: "cs_italy", picture: "cs_italy.jpeg" };
const baggage: ICs2Map = { name: "baggage", map: "ar_baggage", picture: "ar_baggage.jpeg" };

describe("the CS2 server page's maps", () => {
  it("loads a Workshop map by its item and an official map by its name", () => {
    expect(mapCommand(palais)).toBe("host_workshop_map 3257582863");
    expect(mapCommand(italy)).toBe("map cs_italy");
  });

  it("knows the map tiles' commands from the others", () => {
    expect(isMapCommand(mapCommand(palais))).toBe(true);
    expect(isMapCommand(mapCommand(italy))).toBe(true);
    expect(isMapCommand("status")).toBe(false);
    expect(isMapCommand("mp_restartgame 5")).toBe(false);
    expect(isMapCommand("map")).toBe(false);
    expect(isMapCommand(undefined)).toBe(false);
  });

  it("takes each picture from the list's folder, by the name the list gives", () => {
    expect(mapPicture(palais)).toBe("/maps/cs2/3257582863.jpeg");
    expect(mapPicture(italy)).toBe("/maps/cs2/cs_italy.jpeg");
  });

  it("sorts by name, case ignored, without changing the list it is given", () => {
    const list = [palais, italy, baggage];
    expect(sortMaps(list).map((m) => m.name)).toEqual(["baggage", "Italy", "Palais"]);
    expect(list[0]).toBe(palais);
  });
});
