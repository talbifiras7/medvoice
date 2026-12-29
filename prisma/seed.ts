// Fills an empty database with a fictional clinic. Every person here is invented.
import "dotenv/config";
import { parisTime } from "../lib/clinic-time";
import { prisma } from "../lib/prisma";

const DAY_MS = 24 * 60 * 60 * 1000;
const at = (hour: number, minute = 0) => hour * 60 + minute;

const visitTypes = [
  { code: "consultation", name: "Consultation de contrôle", durationMinutes: 30 },
  { code: "detartrage", name: "Détartrage", durationMinutes: 30 },
  { code: "carie", name: "Soin d'une carie", durationMinutes: 45 },
  { code: "extraction", name: "Extraction dentaire", durationMinutes: 60 },
  { code: "urgence", name: "Urgence dentaire", durationMinutes: 20 },
  { code: "orthodontie", name: "Consultation d'orthodontie", durationMinutes: 40 },
];

const dentists = [
  {
    firstName: "Camille",
    lastName: "Moreau",
    does: ["consultation", "detartrage", "carie", "extraction", "urgence"],
  },
  { firstName: "Karim", lastName: "Benali", does: ["consultation", "detartrage", "carie", "urgence"] },
  { firstName: "Sophie", lastName: "Laurent", does: ["consultation", "orthodontie"] },
];

// Monday to Friday with a lunch break, and Saturday morning.
const openingHours = [
  ...[1, 2, 3, 4, 5].flatMap((weekday) => [
    { weekday, opensMinute: at(9), closesMinute: at(12, 30) },
    { weekday, opensMinute: at(14), closesMinute: at(18, 30) },
  ]),
  { weekday: 6, opensMinute: at(9), closesMinute: at(12) },
];

// French public holidays in 2027.
const closedDays = [
  ["2027-01-01", "Jour de l'An"],
  ["2027-03-29", "Lundi de Pâques"],
  ["2027-05-01", "Fête du Travail"],
  ["2027-05-06", "Ascension"],
  ["2027-05-08", "Victoire 1945"],
  ["2027-05-17", "Lundi de Pentecôte"],
  ["2027-07-14", "Fête nationale"],
  ["2027-08-15", "Assomption"],
  ["2027-11-01", "Toussaint"],
  ["2027-11-11", "Armistice 1918"],
  ["2027-12-25", "Noël"],
].map(([date, reason]) => ({ date: new Date(date), reason }));

// Numbers in +33 6 39 98 xx xx are reserved for fiction in France.
const patients = [
  { firstName: "Julie", lastName: "Petit", phone: "+33639980001" },
  { firstName: "Thomas", lastName: "Garnier", phone: "+33639980002" },
  { firstName: "Inès", lastName: "Haddad", phone: "+33639980003" },
  { firstName: "Marc", lastName: "Dubois", phone: "+33639980004" },
  { firstName: "Léa", lastName: "Dubois", phone: "+33639980004" },
];

// Bookings in the week that starts next Monday. `day` 0 is that Monday.
const bookings = [
  { day: 0, minute: at(9), dentist: "Moreau", visit: "detartrage", patient: "Julie" },
  { day: 0, minute: at(9, 30), dentist: "Moreau", visit: "carie", patient: "Thomas" },
  { day: 0, minute: at(14), dentist: "Benali", visit: "consultation", patient: "Marc" },
  { day: 1, minute: at(10), dentist: "Laurent", visit: "orthodontie", patient: "Léa" },
  { day: 2, minute: at(11, 30), dentist: "Moreau", visit: "extraction", patient: "Inès" },
  { day: 3, minute: at(17, 45), dentist: "Benali", visit: "carie", patient: "Julie" },
];

function nextMonday(): number {
  const today = Math.floor(Date.now() / DAY_MS) * DAY_MS;
  const daysAhead = (8 - new Date(today).getUTCDay()) % 7 || 7;
  return today + daysAhead * DAY_MS;
}

async function main() {
  if ((await prisma.dentist.count()) > 0) {
    console.log("The clinic is already there. Nothing changed.");
    return;
  }

  const monday = nextMonday();
  const isClosed = (date: string) =>
    closedDays.some((closed) => closed.date.toISOString().startsWith(date));

  await prisma.$transaction(async (tx) => {
    await tx.openingHours.createMany({ data: openingHours });
    await tx.closedDay.createMany({ data: closedDays });

    const visitByCode = new Map(
      (await tx.visitType.createManyAndReturn({ data: visitTypes })).map((v) => [v.code, v]),
    );
    const patientByName = new Map(
      (await tx.patient.createManyAndReturn({ data: patients })).map((p) => [p.firstName, p]),
    );
    const dentistByName = new Map(
      (
        await tx.dentist.createManyAndReturn({
          data: dentists.map(({ firstName, lastName }) => ({ firstName, lastName })),
        })
      ).map((d) => [d.lastName, d]),
    );

    await tx.dentistVisitType.createMany({
      data: dentists.flatMap(({ lastName, does }) =>
        does.map((code) => ({
          dentistId: dentistByName.get(lastName)!.id,
          visitTypeId: visitByCode.get(code)!.id,
        })),
      ),
    });

    await tx.appointment.createMany({
      data: bookings.flatMap(({ day, minute, dentist, visit, patient }) => {
        const date = new Date(monday + day * DAY_MS).toISOString().slice(0, 10);
        if (isClosed(date)) return [];
        const { id: visitTypeId, durationMinutes } = visitByCode.get(visit)!;
        return {
          dentistId: dentistByName.get(dentist)!.id,
          visitTypeId,
          patientId: patientByName.get(patient)!.id,
          startsAt: parisTime(date, minute),
          endsAt: parisTime(date, minute + durationMinutes),
        };
      }),
    });
  });

  console.log("The fictional clinic is ready.");
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
