import Foundation

// Generated from the complete Atlas bright-star catalog plus src/data/messierCatalog.ts
// and the web's extra showpieces. Coordinates are J2000.

public struct Star: Identifiable, Equatable, Sendable {
    public let id: String
    public let name: String
    public let constellation: String
    public let raHours: Double
    public let decDeg: Double
    public let magnitude: Double
    /// B-V colour index: negative blue-white, ~0.6 sun-like yellow, >1.2 orange-red.
    public let colorIndex: Double?
}

public struct DeepSkyObject: Identifiable, Equatable, Sendable {
    public let id: String
    public let name: String
    public let type: String
    public let raHours: Double
    public let decDeg: Double
    public let magnitude: Double
    public let sizeDeg: Double
}

public enum Catalog {
    public static let stars: [Star] = BrightStarCatalog.stars
    public static let deepSky: [DeepSkyObject] = [
        DeepSkyObject(id: "m1", name: "Crab Nebula", type: "supernova remnant", raHours: 5.57555, decDeg: 22.01447, magnitude: 8.4, sizeDeg: 0.1333),
        DeepSkyObject(id: "m2", name: "M2", type: "globular cluster", raHours: 21.5575, decDeg: -0.82331, magnitude: 6.25, sizeDeg: 0.14),
        DeepSkyObject(id: "m3", name: "M3", type: "globular cluster", raHours: 13.70312, decDeg: 28.37544, magnitude: 6.39, sizeDeg: 0.27),
        DeepSkyObject(id: "m4", name: "M4", type: "globular cluster", raHours: 16.39317, decDeg: -26.52553, magnitude: 5.4, sizeDeg: 0.47),
        DeepSkyObject(id: "m5", name: "M5", type: "globular cluster", raHours: 15.30938, decDeg: 2.08269, magnitude: 5.95, sizeDeg: 0.25),
        DeepSkyObject(id: "m6", name: "Butterfly Cluster", type: "open cluster", raHours: 17.67243, decDeg: -32.25417, magnitude: 4.2, sizeDeg: 0.26),
        DeepSkyObject(id: "m7", name: "Ptolemy's Cluster", type: "open cluster", raHours: 17.89755, decDeg: -34.79283, magnitude: 3.3, sizeDeg: 0.37),
        DeepSkyObject(id: "m8", name: "Lagoon Nebula", type: "nebula", raHours: 18.06146, decDeg: -24.38017, magnitude: 5.8, sizeDeg: 0.75),
        DeepSkyObject(id: "m9", name: "M9", type: "globular cluster", raHours: 17.31994, decDeg: -18.51625, magnitude: 8.42, sizeDeg: 0.115),
        DeepSkyObject(id: "m10", name: "M10", type: "globular cluster", raHours: 16.9525, decDeg: -4.09933, magnitude: 4.98, sizeDeg: 0.155),
        DeepSkyObject(id: "m11", name: "Amas de l'Ecu de Sobieski", type: "open cluster", raHours: 18.85166, decDeg: -6.27003, magnitude: 5.8, sizeDeg: 0.15),
        DeepSkyObject(id: "m12", name: "M12", type: "globular cluster", raHours: 16.78737, decDeg: -1.94783, magnitude: 6.07, sizeDeg: 0.185),
        DeepSkyObject(id: "m13", name: "Hercules Globular Cluster", type: "globular cluster", raHours: 16.6949, decDeg: 36.46131, magnitude: 5.8, sizeDeg: 0.275),
        DeepSkyObject(id: "m14", name: "M14", type: "globular cluster", raHours: 17.62671, decDeg: -3.24592, magnitude: 5.73, sizeDeg: 0.165),
        DeepSkyObject(id: "m15", name: "M15", type: "globular cluster", raHours: 21.49955, decDeg: 12.16683, magnitude: 6.3, sizeDeg: 0.185),
        DeepSkyObject(id: "m16", name: "Eagle Nebula", type: "nebula", raHours: 18.31338, decDeg: -13.80722, magnitude: 6, sizeDeg: 2),
        DeepSkyObject(id: "m17", name: "Checkmark Nebula", type: "nebula", raHours: 18.34642, decDeg: -16.17153, magnitude: 7, sizeDeg: 0.21),
        DeepSkyObject(id: "m18", name: "M18", type: "open cluster", raHours: 18.33291, decDeg: -17.10197, magnitude: 6.9, sizeDeg: 0.1),
        DeepSkyObject(id: "m19", name: "M19", type: "globular cluster", raHours: 17.0438, decDeg: -26.26794, magnitude: 5.57, sizeDeg: 0.125),
        DeepSkyObject(id: "m20", name: "Trifid Nebula", type: "nebula", raHours: 18.04503, decDeg: -22.97189, magnitude: 8.5, sizeDeg: 0.4667),
        DeepSkyObject(id: "m21", name: "M21", type: "open cluster", raHours: 18.0704, decDeg: -22.49006, magnitude: 5.9, sizeDeg: 0.1),
        DeepSkyObject(id: "m22", name: "M22", type: "globular cluster", raHours: 18.60672, decDeg: -23.90342, magnitude: 6.17, sizeDeg: 0.21),
        DeepSkyObject(id: "m23", name: "M23", type: "open cluster", raHours: 17.95133, decDeg: -18.98533, magnitude: 5.5, sizeDeg: 0.28),
        DeepSkyObject(id: "m24", name: "Small Sgr Star Cloud", type: "star association", raHours: 18.28226, decDeg: -18.51456, magnitude: 4.5, sizeDeg: 2),
        DeepSkyObject(id: "m25", name: "M25", type: "open cluster", raHours: 18.52966, decDeg: -19.11494, magnitude: 4.6, sizeDeg: 0.235),
        DeepSkyObject(id: "m26", name: "M26", type: "open cluster", raHours: 18.75518, decDeg: -9.38361, magnitude: 8.87, sizeDeg: 0.1),
        DeepSkyObject(id: "m27", name: "Dumbbell Nebula", type: "planetary nebula", raHours: 19.99344, decDeg: 22.72103, magnitude: 7.4, sizeDeg: 0.1117),
        DeepSkyObject(id: "m28", name: "M28", type: "globular cluster", raHours: 18.40914, decDeg: -24.86983, magnitude: 6.9, sizeDeg: 0.085),
        DeepSkyObject(id: "m29", name: "M29", type: "open cluster", raHours: 20.39938, decDeg: 38.50767, magnitude: 6.6, sizeDeg: 0.06),
        DeepSkyObject(id: "m30", name: "M30", type: "globular cluster", raHours: 21.67278, decDeg: -23.17908, magnitude: 7.1, sizeDeg: 0.15),
        DeepSkyObject(id: "m31", name: "Andromeda Galaxy", type: "galaxy", raHours: 0.71232, decDeg: 41.26906, magnitude: 3.44, sizeDeg: 2.9638),
        DeepSkyObject(id: "m32", name: "M32", type: "galaxy", raHours: 0.71162, decDeg: 40.86528, magnitude: 8.13, sizeDeg: 0.129),
        DeepSkyObject(id: "m33", name: "Triangulum Galaxy", type: "galaxy", raHours: 1.56414, decDeg: 30.66022, magnitude: 5.79, sizeDeg: 1.0348),
        DeepSkyObject(id: "m34", name: "M34", type: "open cluster", raHours: 2.70206, decDeg: 42.74614, magnitude: 5.2, sizeDeg: 0.375),
        DeepSkyObject(id: "m35", name: "M35", type: "open cluster", raHours: 6.15141, decDeg: 24.33864, magnitude: 5.1, sizeDeg: 0.4),
        DeepSkyObject(id: "m36", name: "M36", type: "open cluster", raHours: 5.60493, decDeg: 34.14075, magnitude: 6, sizeDeg: 0.12),
        DeepSkyObject(id: "m37", name: "M37", type: "open cluster", raHours: 5.87176, decDeg: 32.553, magnitude: 5.6, sizeDeg: 0.19),
        DeepSkyObject(id: "m38", name: "M38", type: "open cluster", raHours: 5.47847, decDeg: 35.85492, magnitude: 6.4, sizeDeg: 0.16),
        DeepSkyObject(id: "m39", name: "M39", type: "open cluster", raHours: 21.53009, decDeg: 48.43817, magnitude: 4.6, sizeDeg: 0.325),
        DeepSkyObject(id: "m40", name: "M40", type: "double star", raHours: 12.37114, decDeg: 58.08444, magnitude: 8, sizeDeg: 0.05),
        DeepSkyObject(id: "m41", name: "M41", type: "open cluster", raHours: 6.76665, decDeg: -20.75422, magnitude: 4.5, sizeDeg: 0.2),
        DeepSkyObject(id: "m42", name: "Great Orion Nebula", type: "cluster + nebula", raHours: 5.58791, decDeg: -5.38967, magnitude: 4, sizeDeg: 1.5),
        DeepSkyObject(id: "m43", name: "Mairan's Nebula", type: "nebula", raHours: 5.59205, decDeg: -5.26747, magnitude: 9, sizeDeg: 0.3333),
        DeepSkyObject(id: "m44", name: "Beehive", type: "open cluster", raHours: 8.67283, decDeg: 19.67206, magnitude: 3.1, sizeDeg: 1.81),
        DeepSkyObject(id: "m45", name: "Pleiades", type: "open cluster", raHours: 3.79128, decDeg: 24.10528, magnitude: 1.2, sizeDeg: 2.5),
        DeepSkyObject(id: "m46", name: "M46", type: "open cluster", raHours: 7.69634, decDeg: -14.81, magnitude: 6.1, sizeDeg: 0.35),
        DeepSkyObject(id: "m47", name: "M47", type: "open cluster", raHours: 7.60973, decDeg: -14.48261, magnitude: 4.4, sizeDeg: 0.33),
        DeepSkyObject(id: "m48", name: "M48", type: "open cluster", raHours: 8.22866, decDeg: -5.75044, magnitude: 5.8, sizeDeg: 0.47),
        DeepSkyObject(id: "m49", name: "M49", type: "galaxy", raHours: 12.49632, decDeg: 8.00047, magnitude: 8.28, sizeDeg: 0.1702),
        DeepSkyObject(id: "m50", name: "M50", type: "open cluster", raHours: 7.04458, decDeg: -8.36403, magnitude: 5.9, sizeDeg: 0.235),
        DeepSkyObject(id: "m51", name: "Whirlpool Galaxy", type: "galaxy", raHours: 13.49797, decDeg: 47.19517, magnitude: 8.36, sizeDeg: 0.2285),
        DeepSkyObject(id: "m52", name: "M52", type: "open cluster", raHours: 23.41344, decDeg: 61.59317, magnitude: 6.9, sizeDeg: 0.165),
        DeepSkyObject(id: "m53", name: "M53", type: "globular cluster", raHours: 13.21534, decDeg: 18.16911, magnitude: 7.79, sizeDeg: 0.15),
        DeepSkyObject(id: "m54", name: "M54", type: "globular cluster", raHours: 18.91758, decDeg: -30.4785, magnitude: 7.7, sizeDeg: 0.085),
        DeepSkyObject(id: "m55", name: "M55", type: "globular cluster", raHours: 19.6665, decDeg: -30.96208, magnitude: 6.49, sizeDeg: 0.2),
        DeepSkyObject(id: "m56", name: "M56", type: "globular cluster", raHours: 19.27653, decDeg: 30.1845, magnitude: 8.4, sizeDeg: 0.0967),
        DeepSkyObject(id: "m57", name: "Ring Nebula", type: "planetary nebula", raHours: 18.89306, decDeg: 33.02858, magnitude: 8.8, sizeDeg: 0.0212),
        DeepSkyObject(id: "m58", name: "M58", type: "galaxy", raHours: 12.62876, decDeg: 11.81819, magnitude: 10.3, sizeDeg: 0.0835),
        DeepSkyObject(id: "m59", name: "M59", type: "galaxy", raHours: 12.70062, decDeg: 11.64703, magnitude: 9.56, sizeDeg: 0.0758),
        DeepSkyObject(id: "m60", name: "M60", type: "galaxy", raHours: 12.72777, decDeg: 11.55269, magnitude: 8.79, sizeDeg: 0.113),
        DeepSkyObject(id: "m61", name: "M61", type: "galaxy", raHours: 12.36525, decDeg: 4.47364, magnitude: 10.25, sizeDeg: 0.1148),
        DeepSkyObject(id: "m62", name: "M62", type: "globular cluster", raHours: 17.02017, decDeg: -30.11236, magnitude: 7.39, sizeDeg: 0.13),
        DeepSkyObject(id: "m63", name: "Sunflower Galaxy", type: "galaxy", raHours: 13.2637, decDeg: 42.02928, magnitude: 8.61, sizeDeg: 0.1972),
        DeepSkyObject(id: "m64", name: "Black Eye Galaxy", type: "galaxy", raHours: 12.94546, decDeg: 21.68297, magnitude: 8.52, sizeDeg: 0.1753),
        DeepSkyObject(id: "m65", name: "M65", type: "galaxy", raHours: 11.31553, decDeg: 13.09236, magnitude: 9.32, sizeDeg: 0.1273),
        DeepSkyObject(id: "m66", name: "M66", type: "galaxy", raHours: 11.33749, decDeg: 12.99153, magnitude: 8.92, sizeDeg: 0.1713),
        DeepSkyObject(id: "m67", name: "M67", type: "open cluster", raHours: 8.85559, decDeg: 11.81194, magnitude: 6.9, sizeDeg: 0.55),
        DeepSkyObject(id: "m68", name: "M68", type: "globular cluster", raHours: 12.65778, decDeg: -26.74303, magnitude: 7.96, sizeDeg: 0.11),
        DeepSkyObject(id: "m69", name: "M69", type: "globular cluster", raHours: 18.52312, decDeg: -32.34797, magnitude: 8.31, sizeDeg: 0.095),
        DeepSkyObject(id: "m70", name: "M70", type: "globular cluster", raHours: 18.72018, decDeg: -32.29189, magnitude: 9.06, sizeDeg: 0.11),
        DeepSkyObject(id: "m71", name: "M71", type: "globular cluster", raHours: 19.89614, decDeg: 18.77839, magnitude: 6.1, sizeDeg: 0.115),
        DeepSkyObject(id: "m72", name: "M72", type: "globular cluster", raHours: 20.89109, decDeg: -12.53706, magnitude: 8.96, sizeDeg: 0.075),
        DeepSkyObject(id: "m73", name: "M73", type: "deep sky object", raHours: 20.98221, decDeg: -12.6355, magnitude: 8.9, sizeDeg: 0.05),
        DeepSkyObject(id: "m74", name: "M74", type: "galaxy", raHours: 1.6116, decDeg: 15.78367, magnitude: 9.31, sizeDeg: 0.1648),
        DeepSkyObject(id: "m75", name: "M75", type: "globular cluster", raHours: 20.10134, decDeg: -21.92222, magnitude: 8.26, sizeDeg: 0.06),
        DeepSkyObject(id: "m76", name: "Barbell Nebula", type: "planetary nebula", raHours: 1.70547, decDeg: 51.57547, magnitude: 10.1, sizeDeg: 0.0187),
        DeepSkyObject(id: "m77", name: "M77", type: "galaxy", raHours: 2.71131, decDeg: -0.01328, magnitude: 9.29, sizeDeg: 0.1018),
        DeepSkyObject(id: "m78", name: "M78", type: "reflection nebula", raHours: 5.77939, decDeg: 0.07931, magnitude: 8, sizeDeg: 0.075),
        DeepSkyObject(id: "m79", name: "M79", type: "globular cluster", raHours: 5.40294, decDeg: -24.52422, magnitude: 8.16, sizeDeg: 0.12),
        DeepSkyObject(id: "m80", name: "M80", type: "globular cluster", raHours: 16.28403, decDeg: -22.97511, magnitude: 7.3, sizeDeg: 0.095),
        DeepSkyObject(id: "m81", name: "Bode's Galaxy", type: "galaxy", raHours: 9.92588, decDeg: 69.06531, magnitude: 6.92, sizeDeg: 0.3605),
        DeepSkyObject(id: "m82", name: "Cigar Galaxy", type: "galaxy", raHours: 9.93131, decDeg: 69.67939, magnitude: 8.3, sizeDeg: 0.1832),
        DeepSkyObject(id: "m83", name: "Southern Pinwheel Galaxy", type: "galaxy", raHours: 13.61693, decDeg: -29.86542, magnitude: 7.21, sizeDeg: 0.2268),
        DeepSkyObject(id: "m84", name: "M84", type: "galaxy", raHours: 12.41771, decDeg: 12.88697, magnitude: 9.79, sizeDeg: 0.1235),
        DeepSkyObject(id: "m85", name: "M85", type: "galaxy", raHours: 12.42336, decDeg: 18.1915, magnitude: 9.05, sizeDeg: 0.1158),
        DeepSkyObject(id: "m86", name: "M86", type: "galaxy", raHours: 12.43659, decDeg: 12.94622, magnitude: 8.86, sizeDeg: 0.1922),
        DeepSkyObject(id: "m87", name: "Virgo Galaxy", type: "galaxy", raHours: 12.51373, decDeg: 12.39111, magnitude: 9, sizeDeg: 0.1185),
        DeepSkyObject(id: "m88", name: "M88", type: "galaxy", raHours: 12.5331, decDeg: 14.42039, magnitude: 10.33, sizeDeg: 0.1442),
        DeepSkyObject(id: "m89", name: "M89", type: "galaxy", raHours: 12.59439, decDeg: 12.55633, magnitude: 10.08, sizeDeg: 0.1355),
        DeepSkyObject(id: "m90", name: "M90", type: "galaxy", raHours: 12.61383, decDeg: 13.16294, magnitude: 9.54, sizeDeg: 0.152),
        DeepSkyObject(id: "m91", name: "M91", type: "galaxy", raHours: 12.59068, decDeg: 14.49633, magnitude: 10.96, sizeDeg: 0.0925),
        DeepSkyObject(id: "m92", name: "M92", type: "globular cluster", raHours: 17.28535, decDeg: 43.13653, magnitude: 6.52, sizeDeg: 0.24),
        DeepSkyObject(id: "m93", name: "M93", type: "open cluster", raHours: 7.74145, decDeg: -23.85308, magnitude: 6.2, sizeDeg: 0.25),
        DeepSkyObject(id: "m94", name: "M94", type: "galaxy", raHours: 12.84807, decDeg: 41.12044, magnitude: 8.24, sizeDeg: 0.129),
        DeepSkyObject(id: "m95", name: "M95", type: "galaxy", raHours: 10.73269, decDeg: 11.70381, magnitude: 9.77, sizeDeg: 0.1205),
        DeepSkyObject(id: "m96", name: "M96", type: "galaxy", raHours: 10.77937, decDeg: 11.81994, magnitude: 9.21, sizeDeg: 0.1377),
        DeepSkyObject(id: "m97", name: "Owl Nebula", type: "planetary nebula", raHours: 11.24659, decDeg: 55.01903, magnitude: 9.9, sizeDeg: 0.0597),
        DeepSkyObject(id: "m98", name: "M98", type: "galaxy", raHours: 12.23008, decDeg: 14.90033, magnitude: 10.84, sizeDeg: 0.184),
        DeepSkyObject(id: "m99", name: "Coma Pinwheel", type: "galaxy", raHours: 12.31378, decDeg: 14.4165, magnitude: 9.84, sizeDeg: 0.084),
        DeepSkyObject(id: "m100", name: "M100", type: "galaxy", raHours: 12.3819, decDeg: 15.82181, magnitude: 9.47, sizeDeg: 0.1017),
        DeepSkyObject(id: "m101", name: "M101", type: "galaxy", raHours: 14.05348, decDeg: 54.34894, magnitude: 7.9, sizeDeg: 0.3998),
        DeepSkyObject(id: "m103", name: "M103", type: "open cluster", raHours: 1.55606, decDeg: 60.658, magnitude: 7.4, sizeDeg: 0.075),
        DeepSkyObject(id: "m104", name: "Sombrero Galaxy", type: "galaxy", raHours: 12.66651, decDeg: -11.62306, magnitude: 8.59, sizeDeg: 0.1408),
        DeepSkyObject(id: "m105", name: "M105", type: "galaxy", raHours: 10.79711, decDeg: 12.58161, magnitude: 9.27, sizeDeg: 0.0815),
        DeepSkyObject(id: "m106", name: "M106", type: "galaxy", raHours: 12.31597, decDeg: 47.30397, magnitude: 9.29, sizeDeg: 0.283),
        DeepSkyObject(id: "m107", name: "M107", type: "globular cluster", raHours: 16.5422, decDeg: -13.05364, magnitude: 8.85, sizeDeg: 0.13),
        DeepSkyObject(id: "m108", name: "M108", type: "galaxy", raHours: 11.19194, decDeg: 55.67411, magnitude: 10.05, sizeDeg: 0.0663),
        DeepSkyObject(id: "m109", name: "M109", type: "galaxy", raHours: 11.95999, decDeg: 53.37453, magnitude: 9.88, sizeDeg: 0.1345),
        DeepSkyObject(id: "m110", name: "M110", type: "galaxy", raHours: 0.6728, decDeg: 41.68531, magnitude: 8.15, sizeDeg: 0.2703),
        DeepSkyObject(id: "ngc3372", name: "Carina Nebula", type: "nebula", raHours: 10.752, decDeg: -59.867, magnitude: 1.0, sizeDeg: 2.0),
        DeepSkyObject(id: "ngc7000", name: "North America Nebula", type: "nebula", raHours: 20.974, decDeg: 44.333, magnitude: 4.0, sizeDeg: 2.0),
        DeepSkyObject(id: "omega-centauri", name: "Omega Centauri", type: "globular cluster", raHours: 13.447, decDeg: -47.48, magnitude: 3.9, sizeDeg: 0.6),
    ]

    public static func deepSky(id: String) -> DeepSkyObject? { deepSky.first { $0.id == id } }
}
