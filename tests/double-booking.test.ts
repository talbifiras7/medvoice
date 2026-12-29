// Runs against a real Postgres, because the database itself enforces the rule.
import { PrismaPg } from "@prisma/adapter-pg";
import { afterAll, beforeAll, beforeEach, expect, test } from "vitest";
import { PrismaClient } from "../generated/prisma/client";

const connectionString = process.env.TEST_DATABASE_URL;
if (!connectionString) {
  throw new Error("Set TEST_DATABASE_URL to a migrated test database. See .env.example.");
}
const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString }) });

let dentistId: number;
let otherDentistId: number;
let visitTypeId: number;
let patientId: number;

const nine = new Date("2030-01-07T08:00:00Z");
const minutesAfterNine = (minutes: number) => new Date(nine.getTime() + minutes * 60_000);

const book = (from: number, to: number, dentist = dentistId) =>
  prisma.appointment.create({
    data: {
      dentistId: dentist,
      visitTypeId,
      patientId,
      startsAt: minutesAfterNine(from),
      endsAt: minutesAfterNine(to),
    },
  });

beforeAll(async () => {
  const name = { firstName: "Test", lastName: "Test" };
  dentistId = (await prisma.dentist.create({ data: name })).id;
  otherDentistId = (await prisma.dentist.create({ data: name })).id;
  patientId = (await prisma.patient.create({ data: { ...name, phone: "+33639980099" } })).id;
  visitTypeId = (
    await prisma.visitType.create({
      data: { code: `test-${Date.now()}`, name: "Test", durationMinutes: 30 },
    })
  ).id;
});

beforeEach(() => prisma.appointment.deleteMany({ where: { patientId } }));

afterAll(async () => {
  await prisma.appointment.deleteMany({ where: { patientId } });
  await prisma.visitType.delete({ where: { id: visitTypeId } });
  await prisma.patient.delete({ where: { id: patientId } });
  await prisma.dentist.deleteMany({ where: { id: { in: [dentistId, otherDentistId] } } });
  await prisma.$disconnect();
});

test("only one of ten simultaneous bookings for the same slot succeeds", async () => {
  const results = await Promise.allSettled(Array.from({ length: 10 }, () => book(0, 30)));

  expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
  for (const result of results) {
    if (result.status === "rejected") {
      expect(String(result.reason)).toContain("appointments_no_double_booking");
    }
  }
  expect(await prisma.appointment.count({ where: { dentistId } })).toBe(1);
});

test("a partly overlapping booking is refused", async () => {
  await book(0, 30);
  await expect(book(15, 45)).rejects.toThrow("appointments_no_double_booking");
});

test("moving an appointment onto a taken slot is refused", async () => {
  await book(0, 30);
  const { id } = await book(30, 60);
  await expect(
    prisma.appointment.update({ where: { id }, data: { startsAt: minutesAfterNine(20) } }),
  ).rejects.toThrow("appointments_no_double_booking");
});

test("back-to-back bookings and another dentist are allowed", async () => {
  await book(0, 30);
  await book(30, 60);
  await book(0, 30, otherDentistId);
});

test("cancelling frees the slot", async () => {
  const { id } = await book(0, 30);
  await prisma.appointment.update({ where: { id }, data: { status: "CANCELLED" } });
  await book(0, 30);
});
