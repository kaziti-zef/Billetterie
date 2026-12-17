import { beforeAll, afterAll, beforeEach, describe, expect, it } from "vitest";
import request from "supertest";
import type { Express } from "express";
import type { PrismaClient } from "@prisma/client";
import type * as DatabaseHelpers from "../helpers/database";
import type * as Factories from "../helpers/factories";

const databaseIntegration = process.env.RUN_DB_INTEGRATION_TESTS === "1";
const integrationSuite = databaseIntegration ? describe : describe.skip;

integrationSuite("backend integration", () => {
  let app: Express;
  let prisma: PrismaClient;
  let resetDatabase: typeof DatabaseHelpers.resetDatabase;
  let disconnectDatabase: typeof DatabaseHelpers.disconnectDatabase;
  let createUser: typeof Factories.createUser;
  let createEvent: typeof Factories.createEvent;
  let assign: typeof Factories.assign;
  let login: typeof Factories.login;
  let firstCategoryId: typeof Factories.firstCategoryId;

  beforeAll(async () => {
    const [server, database, factories, prismaModule] = await Promise.all([
      import("../../src/app"),
      import("../helpers/database"),
      import("../helpers/factories"),
      import("../../src/lib/prisma"),
    ]);
    app = server.app;
    prisma = prismaModule.prisma;
    resetDatabase = database.resetDatabase;
    disconnectDatabase = database.disconnectDatabase;
    createUser = factories.createUser;
    createEvent = factories.createEvent;
    assign = factories.assign;
    login = factories.login;
    firstCategoryId = factories.firstCategoryId;
    await prisma.$connect();
    // Imports dynamiques + connexion : plus long que le délai par défaut quand toute la suite tourne.
  }, 30_000);

  beforeEach(async () => {
    await resetDatabase();
  });

  afterAll(async () => {
    await disconnectDatabase();
  });

  it("enforces password changes while allowing me and password change", async () => {
    const agent = await createUser("AGENT", { mustChangePassword: true });
    const token = await login(agent);

    const blocked = await request(app)
      .get("/api/events")
      .set("Authorization", `Bearer ${token}`);
    const me = await request(app)
      .get("/api/auth/me")
      .set("Authorization", `Bearer ${token}`);
    const changed = await request(app)
      .post("/api/auth/change-password")
      .set("Authorization", `Bearer ${token}`)
      .send({ currentPassword: "TestPassword1", newPassword: "NewPassword2" });

    expect(blocked.status).toBe(403);
    expect(blocked.body.error.code).toBe("PASSWORD_CHANGE_REQUIRED");
    expect(me.status).toBe(200);
    expect(changed.status).toBe(200);
    expect(changed.body.data.token).toEqual(expect.any(String));
  });

  it("manages ticket classes: price snapshot, couple tickets, stats and deletion rules", async () => {
    const admin = await createUser("SUPER_ADMIN");
    const manager = await createUser("GESTIONNAIRE");
    const agent = await createUser("AGENT");
    const event = await createEvent("OUVERT", admin.id);
    await assign(manager, event);
    await assign(agent, event);
    const adminToken = await login(admin);
    const managerToken = await login(manager);
    const agentToken = await login(agent);
    const base = `/api/events/${event.id}/categories`;

    const vip = await request(app).post(base).set("Authorization", `Bearer ${adminToken}`).send({ name: "VIP", price: 15000 });
    expect(vip.status).toBe(201);
    const couple = await request(app).post(base).set("Authorization", `Bearer ${adminToken}`).send({ name: "Couple", price: 20000, seats: 2 });
    expect(couple.status).toBe(201);
    const taken = await request(app).post(base).set("Authorization", `Bearer ${adminToken}`).send({ name: "VIP", price: 1 });
    expect(taken.status).toBe(409);
    const forbidden = await request(app).post(base).set("Authorization", `Bearer ${managerToken}`).send({ name: "X", price: 1 });
    expect(forbidden.status).toBe(403);

    const list = await request(app).get(base).set("Authorization", `Bearer ${managerToken}`);
    expect(list.status).toBe(200);
    expect(list.body.data.map((category: { name: string }) => category.name)).toEqual(["Standard", "VIP", "Couple"]);

    const tickets = `/api/events/${event.id}/tickets`;
    const withoutPartner = await request(app).post(tickets).set("Authorization", `Bearer ${managerToken}`)
      .send({ firstName: "Jean", lastName: "Mbarga", phone: "690000001", categoryId: couple.body.data.id });
    expect(withoutPartner.status).toBe(400);
    const coupleTicket = await request(app).post(tickets).set("Authorization", `Bearer ${managerToken}`)
      .send({ firstName: "Jean", lastName: "Mbarga", phone: "690000001", categoryId: couple.body.data.id, secondFirstName: "Brenda", secondLastName: "Fotso" });
    expect(coupleTicket.status).toBe(201);
    expect(coupleTicket.body.data).toMatchObject({ price: 20000, secondLastName: "Fotso", category: { name: "Couple", seats: 2 } });
    const vipWithPartner = await request(app).post(tickets).set("Authorization", `Bearer ${managerToken}`)
      .send({ firstName: "Awa", lastName: "Ngono", phone: "690000002", categoryId: vip.body.data.id, secondFirstName: "X", secondLastName: "Y" });
    expect(vipWithPartner.status).toBe(400);
    const defaultTicket = await request(app).post(tickets).set("Authorization", `Bearer ${managerToken}`)
      .send({ firstName: "Paul", lastName: "Eto", phone: "690000003" });
    expect(defaultTicket.status).toBe(201);
    expect(defaultTicket.body.data.category.name).toBe("Standard");

    // Le prix modifié ne s'applique qu'aux nouveaux billets.
    const repriced = await request(app).patch(`${base}/${couple.body.data.id}`).set("Authorization", `Bearer ${adminToken}`).send({ price: 25000 });
    expect(repriced.status).toBe(200);
    const detail = await request(app).get(`/api/tickets/${coupleTicket.body.data.id}`).set("Authorization", `Bearer ${managerToken}`);
    expect(detail.body.data.price).toBe(20000);
    const seatsChange = await request(app).patch(`${base}/${couple.body.data.id}`).set("Authorization", `Bearer ${adminToken}`).send({ seats: 1 });
    expect(seatsChange.status).toBe(422);

    // Scan d'un billet couple : les deux noms, et une entrée compte pour deux personnes.
    const scan = await request(app).post("/api/scans").set("Authorization", `Bearer ${agentToken}`)
      .send({ eventId: event.id, rawToken: coupleTicket.body.data.qrPayload });
    expect(scan.body.data.ticket).toMatchObject({ secondFirstName: "Brenda", category: { name: "Couple", seats: 2 } });
    await request(app).post(`/api/scans/${scan.body.data.scanId}/decision`).set("Authorization", `Bearer ${agentToken}`).send({ decision: "ACCEPTE" });
    const stats = await request(app).get(`/api/events/${event.id}/stats`).set("Authorization", `Bearer ${adminToken}`);
    expect(stats.body.data).toMatchObject({ attendees: 2, ticketsEntered: 1, revenue: 20000 });

    const deleteUsed = await request(app).delete(`${base}/${couple.body.data.id}`).set("Authorization", `Bearer ${adminToken}`);
    expect(deleteUsed.status).toBe(422);
    const deleteVip = await request(app).delete(`${base}/${vip.body.data.id}`).set("Authorization", `Bearer ${adminToken}`);
    expect(deleteVip.status).toBe(204);
  });

  it("revokes previous sessions after a password change or reset", async () => {
    const admin = await createUser("SUPER_ADMIN");
    const manager = await createUser("GESTIONNAIRE", { password: "Initial123" });
    const adminToken = await login(admin);
    const oldToken = await login(manager, "Initial123");
    // Le jeton doit être émis dans une seconde antérieure au changement (iat est en secondes).
    await new Promise((resolve) => setTimeout(resolve, 1100));

    const changed = await request(app)
      .post("/api/auth/change-password")
      .set("Authorization", `Bearer ${oldToken}`)
      .send({ currentPassword: "Initial123", newPassword: "Nouveau456" });
    expect(changed.status).toBe(200);
    const newToken = changed.body.data.token as string;

    const withOld = await request(app).get("/api/events").set("Authorization", `Bearer ${oldToken}`);
    expect(withOld.status).toBe(401);
    const withNew = await request(app).get("/api/events").set("Authorization", `Bearer ${newToken}`);
    expect(withNew.status).toBe(200);

    await new Promise((resolve) => setTimeout(resolve, 1100));
    const reset = await request(app)
      .post(`/api/users/${manager.id}/reset-password`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ temporaryPassword: "Temporaire789" });
    expect(reset.status).toBeLessThan(300);
    const afterReset = await request(app).get("/api/auth/me").set("Authorization", `Bearer ${newToken}`);
    expect(afterReset.status).toBe(401);
  });

  it("creates accounts with event assignments and protects admin accounts", async () => {
    const admin = await createUser("SUPER_ADMIN");
    const event = await createEvent("BROUILLON", admin.id);
    const adminToken = await login(admin);
    const response = await request(app)
      .post("/api/users")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        email: "manager@example.test",
        firstName: "Awa",
        lastName: "Ngono",
        role: "GESTIONNAIRE",
        temporaryPassword: "Temporary1",
        eventIds: [event.id],
      });

    expect(response.status).toBe(201);
    expect(response.body.data.passwordHash).toBeUndefined();
    expect(
      await prisma.eventAssignment.count({
        where: { userId: response.body.data.id, eventId: event.id },
      }),
    ).toBe(1);

    const selfUpdate = await request(app)
      .patch(`/api/users/${admin.id}`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ isActive: false });
    expect(selfUpdate.status).toBe(422);
    expect(selfUpdate.body.error.code).toBe("SELF_MODIFICATION");
  });

  it("restricts events by assignment and validates status transitions", async () => {
    const admin = await createUser("SUPER_ADMIN");
    const manager = await createUser("GESTIONNAIRE");
    const unassignedManager = await createUser("GESTIONNAIRE");
    const event = await createEvent("BROUILLON", admin.id);
    await assign(manager, event, admin.id);

    const token = await login(manager);
    const visible = await request(app)
      .get(`/api/events/${event.id}`)
      .set("Authorization", `Bearer ${token}`);
    const hidden = await request(app)
      .get(`/api/events/${event.id}`)
      .set("Authorization", `Bearer ${await login(unassignedManager)}`);
    const adminToken = await login(admin);
    const opened = await request(app)
      .post(`/api/events/${event.id}/status`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ status: "OUVERT" });
    const invalidTransition = await request(app)
      .post(`/api/events/${event.id}/status`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ status: "BROUILLON" });

    expect(visible.status).toBe(200);
    expect(hidden.status).toBe(404);
    expect(opened.status).toBe(200);
    expect(invalidTransition.status).toBe(422);
    expect(invalidTransition.body.error.code).toBe("INVALID_STATUS_TRANSITION");
  });

  it("creates unique tickets and applies serialized entry verdicts", async () => {
    const admin = await createUser("SUPER_ADMIN");
    const manager = await createUser("GESTIONNAIRE");
    const agent = await createUser("AGENT");
    const event = await createEvent("OUVERT", admin.id);
    await assign(manager, event, admin.id);
    await assign(agent, event, admin.id);
    const managerToken = await login(manager);
    const created = await request(app)
      .post(`/api/events/${event.id}/tickets`)
      .set("Authorization", `Bearer ${managerToken}`)
      .send({ firstName: "Jean", lastName: "Mbarga", phone: "690000000" });

    expect(created.status).toBe(201);
    expect(created.body.data.phone).toBe("+237690000000");
    expect(created.body.data.qrPayload).toMatch(/^BLT1:[A-Za-z0-9_-]{43}$/);

    const duplicate = await request(app)
      .post(`/api/events/${event.id}/tickets`)
      .set("Authorization", `Bearer ${managerToken}`)
      .send({ firstName: "jean", lastName: "mbarga", phone: "+237690000000" });
    expect(duplicate.status).toBe(409);
    expect(duplicate.body.error.code).toBe("DUPLICATE_TICKET");

    const agentToken = await login(agent);
    const firstScan = await request(app)
      .post("/api/scans")
      .set("Authorization", `Bearer ${agentToken}`)
      .send({ eventId: event.id, rawToken: created.body.data.qrPayload });
    expect(firstScan.status).toBe(200);
    expect(firstScan.body.data.result).toBe("PREMIERE_ENTREE");
    expect(firstScan.body.data.ticket.phone).toBeUndefined();

    const decision = await request(app)
      .post(`/api/scans/${firstScan.body.data.scanId}/decision`)
      .set("Authorization", `Bearer ${agentToken}`)
      .send({ decision: "ACCEPTE" });
    expect(decision.status).toBe(200);

    const repeatedScan = await request(app)
      .post("/api/scans")
      .set("Authorization", `Bearer ${agentToken}`)
      .send({ eventId: event.id, rawToken: created.body.data.qrPayload });
    expect(repeatedScan.body.data.result).toBe("DOUBLON_SUSPECT");

    const unknownScan = await request(app)
      .post("/api/scans")
      .set("Authorization", `Bearer ${agentToken}`)
      .send({ eventId: event.id, rawToken: "invalid-token" });
    expect(unknownScan.body.data.result).toBe("INCONNU");
    expect(unknownScan.body.data.decision).toBe("REFUSE");
  });

  it("stores image templates and serves conditional background requests", async () => {
    const admin = await createUser("SUPER_ADMIN");
    const event = await createEvent("BROUILLON", admin.id);
    const token = await login(admin);
    const png = Buffer.alloc(24);
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]).copy(png);
    png.writeUInt32BE(13, 8);
    png.write("IHDR", 12, "ascii");
    png.writeUInt32BE(600, 16);
    png.writeUInt32BE(600, 20);
    const layout = {
      schemaVersion: 1,
      fields: [
        {
          key: "qr",
          x: 0,
          y: 0,
          size: 200,
          margin: 0,
          darkColor: "#000000",
          lightColor: "#FFFFFF",
        },
      ],
    };

    const saved = await request(app)
      .put(`/api/events/${event.id}/categories/${await firstCategoryId(event.id)}/template`)
      .set("Authorization", `Bearer ${token}`)
      .field("layout", JSON.stringify(layout))
      .attach("background", png, {
        filename: "ticket.png",
        contentType: "image/png",
      });
    expect(saved.status).toBe(200);
    expect(saved.body.data.version).toBe(1);

    const background = await request(app)
      .get(`/api/events/${event.id}/categories/${await firstCategoryId(event.id)}/template/background`)
      .set("Authorization", `Bearer ${token}`)
      .buffer(true)
      .parse((response, callback) => {
        const chunks: Buffer[] = [];
        response.on("data", (chunk: Buffer) => chunks.push(chunk));
        response.on("end", () => callback(null, Buffer.concat(chunks)));
      });
    const cached = await request(app)
      .get(`/api/events/${event.id}/categories/${await firstCategoryId(event.id)}/template/background`)
      .set("Authorization", `Bearer ${token}`)
      .set("If-None-Match", background.headers.etag);
    expect(background.status).toBe(200);
    expect(background.headers["content-type"]).toMatch(/^image\/png/);
    // Les octets bruts de l'image, pas leur sérialisation JSON.
    expect(Buffer.compare(background.body as Buffer, png)).toBe(0);
    expect(cached.status).toBe(304);
  });

  it("keeps the optional interface colour of a template layout", async () => {
    const admin = await createUser("SUPER_ADMIN");
    const event = await createEvent("BROUILLON", admin.id);
    const token = await login(admin);
    const png = Buffer.alloc(24);
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]).copy(png);
    png.writeUInt32BE(13, 8);
    png.write("IHDR", 12, "ascii");
    png.writeUInt32BE(600, 16);
    png.writeUInt32BE(600, 20);
    const layout = {
      schemaVersion: 1,
      fields: [
        { key: "qr", x: 0, y: 0, size: 200, margin: 0, darkColor: "#000000", lightColor: "#FFFFFF" },
      ],
      theme: { primary: "#0B6E4F" },
    };

    const saved = await request(app)
      .put(`/api/events/${event.id}/categories/${await firstCategoryId(event.id)}/template`)
      .set("Authorization", `Bearer ${token}`)
      .field("layout", JSON.stringify(layout))
      .attach("background", png, { filename: "ticket.png", contentType: "image/png" });
    expect(saved.status).toBe(200);
    expect(saved.body.data.layout.theme).toEqual({ primary: "#0B6E4F" });

    const invalid = await request(app)
      .put(`/api/events/${event.id}/categories/${await firstCategoryId(event.id)}/template`)
      .set("Authorization", `Bearer ${token}`)
      .field("layout", JSON.stringify({ ...layout, theme: { primary: "vert" } }));
    expect(invalid.status).toBe(400);
  });
});
