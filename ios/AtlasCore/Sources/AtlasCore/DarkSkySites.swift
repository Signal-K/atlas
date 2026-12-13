import Foundation

/// A well-known dark-sky place with its approximate Bortle class.
///
/// Port of `DARK_SKY_SITES` in `src/lib/darkSky.ts` (keep in step). This is a curated
/// static list, not a live light-pollution service: there is no confirmed light-pollution
/// API in the project yet (see `docs/light-pollution-api-research.md`).
public struct DarkSkySite: Identifiable, Equatable, Sendable {
    public let id: String
    public let name: String
    public let latitude: Double
    public let longitude: Double
    /// 1 (darkest) to 9 (inner city).
    public let bortleClass: Int
    public let notes: String

    public init(id: String, name: String, latitude: Double, longitude: Double, bortleClass: Int, notes: String) {
        self.id = id
        self.name = name
        self.latitude = latitude
        self.longitude = longitude
        self.bortleClass = bortleClass
        self.notes = notes
    }
}

public enum DarkSkySites {
    public static let all: [DarkSkySite] = [
        DarkSkySite(id: "lake-tekapo", name: "Lake Tekapo / Aoraki Mackenzie Dark Sky Reserve", latitude: -44.0055, longitude: 170.4794, bortleClass: 1, notes: "Gold-tier International Dark Sky Reserve, Southern Hemisphere."),
        DarkSkySite(id: "stewart-island", name: "Stewart Island / Rakiura Dark Sky Sanctuary", latitude: -46.9833, longitude: 168.1333, bortleClass: 1, notes: "New Zealand's first Dark Sky Sanctuary."),
        DarkSkySite(id: "great-barrier-island", name: "Great Barrier Island Dark Sky Sanctuary", latitude: -36.1833, longitude: 175.4167, bortleClass: 2, notes: "Dark Sky Sanctuary a short ferry/flight from Auckland."),
        DarkSkySite(id: "nambung", name: "Nambung National Park, WA", latitude: -30.6167, longitude: 115.1167, bortleClass: 2, notes: "Remote coastal desert, minimal light dome from Perth."),
        DarkSkySite(id: "warrumbungle", name: "Warrumbungle National Park, NSW", latitude: -31.2833, longitude: 149.0, bortleClass: 2, notes: "Australia's first Dark Sky Park."),
        DarkSkySite(id: "lerderderg", name: "Lerderderg State Park", latitude: -37.55, longitude: 144.35, bortleClass: 4, notes: "Rural observing area within an easy drive of Melbourne."),
        DarkSkySite(id: "blue-mountains", name: "Blue Mountains (Jenolan area), NSW", latitude: -33.8167, longitude: 150.0167, bortleClass: 4, notes: "Closest reliably rural sky within reach of Sydney."),
        DarkSkySite(id: "river-murray", name: "River Murray Dark Sky Park, SA", latitude: -34.5, longitude: 139.9, bortleClass: 3, notes: "Dark Sky Park along the Murray, within reach of Adelaide."),
        DarkSkySite(id: "wairarapa", name: "Wairarapa (Aorangi Range), NZ", latitude: -41.25, longitude: 175.4, bortleClass: 3, notes: "Rural dark sky over the ranges from Wellington."),
        DarkSkySite(id: "atacama", name: "Atacama Desert (San Pedro de Atacama)", latitude: -22.9098, longitude: -68.1997, bortleClass: 1, notes: "Among the driest, darkest skies on Earth; home to major observatories."),
        DarkSkySite(id: "elqui-valley", name: "Elqui Valley Dark Sky Sanctuary", latitude: -30.1667, longitude: -70.5, bortleClass: 1, notes: "Gold-tier sanctuary in Chile, near several public observatories."),
        DarkSkySite(id: "sierra-la-ventana", name: "Sierra de la Ventana, Buenos Aires Province", latitude: -38.15, longitude: -61.8, bortleClass: 3, notes: "Rural range sky within reach of Buenos Aires."),
        DarkSkySite(id: "villa-de-leyva", name: "Villa de Leyva highlands", latitude: 5.6333, longitude: -73.5333, bortleClass: 3, notes: "High-altitude rural sky within reach of Bogotá."),
        DarkSkySite(id: "nazca", name: "Nazca / Ica desert", latitude: -14.8333, longitude: -75.1, bortleClass: 2, notes: "Coastal desert sky within reach of Lima."),
        DarkSkySite(id: "death-valley", name: "Death Valley National Park", latitude: 36.5054, longitude: -117.0794, bortleClass: 2, notes: "Gold-tier Dark Sky Park, US."),
        DarkSkySite(id: "joshua-tree", name: "Joshua Tree National Park", latitude: 33.8734, longitude: -115.901, bortleClass: 2, notes: "Dark Sky Park within reach of Los Angeles / San Diego."),
        DarkSkySite(id: "anza-borrego", name: "Anza-Borrego Desert State Park", latitude: 33.2585, longitude: -116.4, bortleClass: 2, notes: "International Dark Sky Park, Southern California desert."),
        DarkSkySite(id: "cherry-springs", name: "Cherry Springs State Park, PA", latitude: 41.6631, longitude: -77.8258, bortleClass: 2, notes: "One of the darkest sites in the Eastern US."),
        DarkSkySite(id: "katahdin-woods", name: "Katahdin Woods and Waters, ME", latitude: 45.9, longitude: -68.85, bortleClass: 2, notes: "Dark Sky Sanctuary in northern New England, reachable from Boston."),
        DarkSkySite(id: "headlands-mi", name: "Headlands International Dark Sky Park, MI", latitude: 45.7756, longitude: -84.7669, bortleClass: 2, notes: "Dark Sky Park at the top of the Michigan mitten."),
        DarkSkySite(id: "great-basin", name: "Great Basin National Park, NV", latitude: 39.0058, longitude: -114.2161, bortleClass: 1, notes: "One of the darkest parks in the continental US."),
        DarkSkySite(id: "big-bend", name: "Big Bend National Park, TX", latitude: 29.25, longitude: -103.25, bortleClass: 1, notes: "Darkest measured sky of any US national park, near Houston/Austin."),
        DarkSkySite(id: "enchanted-rock", name: "Enchanted Rock State Natural Area, TX", latitude: 30.5069, longitude: -98.8189, bortleClass: 3, notes: "Dark Sky Sanctuary within a few hours of Houston."),
        DarkSkySite(id: "central-idaho", name: "Central Idaho Dark Sky Reserve", latitude: 44.2, longitude: -114.9, bortleClass: 1, notes: "First Dark Sky Reserve in the US, near Sun Valley."),
        DarkSkySite(id: "chaco-culture", name: "Chaco Culture National Historical Park, NM", latitude: 36.0608, longitude: -107.9558, bortleClass: 2, notes: "Remote Dark Sky Park in the high desert, within reach of Denver."),
        DarkSkySite(id: "point-reyes", name: "Point Reyes National Seashore", latitude: 38.0678, longitude: -122.8067, bortleClass: 3, notes: "Rural coastal sky within an easy drive of San Francisco."),
        DarkSkySite(id: "olympic-np", name: "Olympic National Park, WA", latitude: 47.8021, longitude: -123.6044, bortleClass: 3, notes: "Rural coastal/mountain sky within reach of Seattle."),
        DarkSkySite(id: "staunton-sp", name: "Staunton State Park, CO", latitude: 39.4547, longitude: -105.3572, bortleClass: 3, notes: "Dark Sky Park in the foothills within reach of Denver."),
        DarkSkySite(id: "cypress-hills", name: "Cypress Hills Interprovincial Park", latitude: 49.65, longitude: -110.0, bortleClass: 2, notes: "Dark Sky Preserve on the Alberta/Saskatchewan border."),
        DarkSkySite(id: "mont-megantic", name: "Mont-Mégantic International Dark Sky Reserve", latitude: 45.4553, longitude: -71.1517, bortleClass: 2, notes: "First International Dark Sky Reserve, Quebec."),
        DarkSkySite(id: "torrance-barrens", name: "Torrance Barrens Dark Sky Preserve", latitude: 44.95, longitude: -79.35, bortleClass: 2, notes: "Ontario's first Dark Sky Preserve, within reach of Toronto."),
        DarkSkySite(id: "gulf-islands", name: "Gulf Islands (Saturna Island), BC", latitude: 48.7833, longitude: -123.2, bortleClass: 3, notes: "Dark Sky Preserve within a ferry ride of Vancouver."),
        DarkSkySite(id: "kielder", name: "Kielder Water & Forest Park", latitude: 55.2278, longitude: -2.5722, bortleClass: 2, notes: "UK Dark Sky Park in Northumberland."),
        DarkSkySite(id: "brecon-beacons", name: "Brecon Beacons National Park", latitude: 51.8833, longitude: -3.4333, bortleClass: 3, notes: "Accessible Dark Sky Reserve in Wales."),
        DarkSkySite(id: "exmoor", name: "Exmoor National Park", latitude: 51.15, longitude: -3.65, bortleClass: 3, notes: "Europe's first Dark Sky Reserve, within reach of London/Bristol."),
        DarkSkySite(id: "kerry", name: "Kerry International Dark Sky Reserve", latitude: 51.8333, longitude: -10.2167, bortleClass: 2, notes: "Gold-tier reserve on the Iveragh Peninsula, within reach of Dublin/Cork."),
        DarkSkySite(id: "westhavelland", name: "Westhavelland Nature Park", latitude: 52.7167, longitude: 12.35, bortleClass: 3, notes: "Star Park an hour from Berlin."),
        DarkSkySite(id: "eifel-np", name: "Eifel National Park", latitude: 50.5, longitude: 6.4167, bortleClass: 3, notes: "Dark Sky Park within reach of the Rhine-Ruhr region."),
        DarkSkySite(id: "rhoen", name: "Rhön Biosphere Reserve Star Park", latitude: 50.45, longitude: 10.0, bortleClass: 3, notes: "Star Park central to several German cities."),
        DarkSkySite(id: "lauwersmeer", name: "Lauwersmeer National Park", latitude: 53.35, longitude: 6.25, bortleClass: 3, notes: "Dark Sky Park in the Netherlands, within reach of Amsterdam."),
        DarkSkySite(id: "cevennes", name: "Cévennes International Dark Sky Reserve", latitude: 44.25, longitude: 3.6, bortleClass: 2, notes: "Large reserve in southern France."),
        DarkSkySite(id: "pic-du-midi", name: "Pic du Midi Dark Sky Reserve", latitude: 42.9369, longitude: 0.1411, bortleClass: 2, notes: "Pyrenees reserve around a working observatory."),
        DarkSkySite(id: "gredos", name: "Sierra de Gredos Starlight Reserve", latitude: 40.25, longitude: -5.25, bortleClass: 2, notes: "Starlight Reserve within reach of Madrid."),
        DarkSkySite(id: "extremadura", name: "Extremadura Starlight Reserve", latitude: 39.5, longitude: -6.0, bortleClass: 1, notes: "Very dark rural reserve in western Spain."),
        DarkSkySite(id: "alqueva", name: "Alqueva Dark Sky Reserve", latitude: 38.2, longitude: -7.5, bortleClass: 2, notes: "Dark Sky Reserve within reach of Lisbon."),
        DarkSkySite(id: "colle-est-cesio", name: "Alpi Marittime area", latitude: 44.15, longitude: 7.4, bortleClass: 3, notes: "Rural alpine sky within reach of northern Italy."),
        DarkSkySite(id: "gran-sasso", name: "Gran Sasso e Monti della Laga", latitude: 42.45, longitude: 13.55, bortleClass: 2, notes: "Dark mountain sky within reach of Rome."),
        DarkSkySite(id: "grossmugl", name: "Grossmugl Star Park", latitude: 48.4167, longitude: 16.35, bortleClass: 3, notes: "Star Park within reach of Vienna."),
        DarkSkySite(id: "zselic", name: "Zselic Starry Sky Park", latitude: 46.25, longitude: 17.75, bortleClass: 3, notes: "Starry Sky Park within reach of Budapest."),
        DarkSkySite(id: "bieszczady", name: "Bieszczady Dark Sky Park", latitude: 49.15, longitude: 22.6, bortleClass: 2, notes: "One of the darkest skies in Central Europe."),
        DarkSkySite(id: "izera", name: "Izera Dark Sky Park", latitude: 50.85, longitude: 15.35, bortleClass: 3, notes: "Dark Sky Park spanning the Polish-Czech border."),
        DarkSkySite(id: "korema", name: "Kõrvemaa Landscape Protection Area", latitude: 59.279, longitude: 25.554, bortleClass: 4, notes: "Rural forest and wetland landscape east of Tallinn."),
        DarkSkySite(id: "lahemaa", name: "Lahemaa National Park", latitude: 59.512, longitude: 25.885, bortleClass: 4, notes: "Rural coastal sky north-east of Tallinn."),
        DarkSkySite(id: "soomaa", name: "Soomaa National Park", latitude: 58.45, longitude: 25.15, bortleClass: 4, notes: "Rural wetland sky in southern Estonia."),
        DarkSkySite(id: "gauja", name: "Gauja National Park", latitude: 57.2, longitude: 25.0, bortleClass: 4, notes: "Rural forested sky within reach of Riga."),
        DarkSkySite(id: "labanoras", name: "Labanoras Regional Park", latitude: 55.3, longitude: 25.75, bortleClass: 4, notes: "Rural sky within reach of Vilnius."),
        DarkSkySite(id: "bialowieza", name: "Białowieża Forest", latitude: 52.7, longitude: 23.85, bortleClass: 3, notes: "Ancient forest sky within reach of Warsaw."),
        DarkSkySite(id: "sjaelso", name: "North Zealand rural sky", latitude: 56.0, longitude: 12.2, bortleClass: 4, notes: "Rural coastal sky within reach of Copenhagen."),
        DarkSkySite(id: "blafjoll", name: "Þingvellir National Park", latitude: 64.2558, longitude: -21.1297, bortleClass: 2, notes: "UNESCO site and dark sky area within reach of Reykjavik."),
        DarkSkySite(id: "nuuksio", name: "Nuuksio National Park", latitude: 60.3, longitude: 24.5667, bortleClass: 3, notes: "Rural forest sky within reach of Helsinki."),
        DarkSkySite(id: "femundsmarka", name: "Femundsmarka National Park", latitude: 62.15, longitude: 12.15, bortleClass: 2, notes: "Norway Dark Sky Park within reach of Oslo."),
        DarkSkySite(id: "tyresta", name: "Tyresta National Park", latitude: 59.15, longitude: 18.35, bortleClass: 3, notes: "Rural forest sky within reach of Stockholm."),
        DarkSkySite(id: "zeus-parnitha", name: "Mount Parnitha National Park", latitude: 38.15, longitude: 23.75, bortleClass: 3, notes: "Rural mountain sky within reach of Athens."),
        DarkSkySite(id: "yedigoller", name: "Yedigöller National Park", latitude: 40.85, longitude: 31.6, bortleClass: 3, notes: "Rural forest sky within reach of Istanbul."),
        DarkSkySite(id: "prioksko-terrasny", name: "Prioksko-Terrasny Nature Reserve", latitude: 54.9, longitude: 37.5667, bortleClass: 4, notes: "Rural reserve sky within reach of Moscow."),
        DarkSkySite(id: "namibrand", name: "NamibRand Nature Reserve", latitude: -25.0, longitude: 16.0, bortleClass: 1, notes: "Gold-tier reserve, Namibia."),
        DarkSkySite(id: "sutherland", name: "Sutherland / Karoo (SAAO site)", latitude: -32.3833, longitude: 20.8104, bortleClass: 1, notes: "Home to the South African Astronomical Observatory; very dark Karoo sky."),
        DarkSkySite(id: "cederberg", name: "Cederberg Wilderness Area", latitude: -32.3833, longitude: 19.05, bortleClass: 2, notes: "Dark mountain sky within reach of Cape Town."),
        DarkSkySite(id: "ramon-crater", name: "Mitzpe Ramon / Ramon Crater", latitude: 30.6094, longitude: 34.8014, bortleClass: 1, notes: "Israeli Dark Sky Park in the Negev, within reach of Tel Aviv."),
        DarkSkySite(id: "al-marmoom", name: "Al Marmoom Desert Conservation Reserve", latitude: 24.8167, longitude: 55.35, bortleClass: 3, notes: "Protected desert sky within reach of Dubai."),
        DarkSkySite(id: "edom-mountains", name: "Wadi Rum-adjacent desert (Jordan border area)", latitude: 29.55, longitude: 35.4167, bortleClass: 1, notes: "Remote desert sky near the Jordanian border."),
        DarkSkySite(id: "siwa", name: "Siwa Oasis", latitude: 29.2, longitude: 25.5194, bortleClass: 2, notes: "Remote Western Desert oasis, far from Cairo light domes."),
        DarkSkySite(id: "ngong-hills", name: "Ngong Hills rural sky", latitude: -1.4, longitude: 36.6167, bortleClass: 3, notes: "Rural highland sky within reach of Nairobi."),
        DarkSkySite(id: "hanle", name: "Hanle Dark Sky Reserve, Ladakh", latitude: 32.7794, longitude: 78.9642, bortleClass: 1, notes: "India's first Dark Sky Reserve, high-altitude and very dark."),
        DarkSkySite(id: "nubra-valley", name: "Nubra Valley", latitude: 34.6833, longitude: 77.5667, bortleClass: 2, notes: "High-altitude Himalayan valley sky within reach of Ladakh."),
        DarkSkySite(id: "iriomote", name: "Iriomote-Ishigaki National Park", latitude: 24.35, longitude: 123.8, bortleClass: 1, notes: "Dark Sky Park in Okinawa, one of the darkest skies in Japan."),
        DarkSkySite(id: "oshu-mizusawa", name: "Rural Iwate countryside", latitude: 39.15, longitude: 141.15, bortleClass: 3, notes: "Rural sky within reach of Tokyo/Sendai by rail."),
        DarkSkySite(id: "yeongyang", name: "Yeongyang Firefly Eco Park", latitude: 36.6667, longitude: 129.1167, bortleClass: 2, notes: "Asia's first Dark Sky Park, within reach of Seoul/Daegu."),
        DarkSkySite(id: "alxa-desert", name: "Alxa Desert (Inner Mongolia)", latitude: 39.0, longitude: 105.5, bortleClass: 1, notes: "Remote desert sky within reach of Beijing by rail."),
        DarkSkySite(id: "khao-yai", name: "Khao Yai National Park", latitude: 14.4333, longitude: 101.3667, bortleClass: 3, notes: "Rural forest sky within reach of Bangkok."),
    ]
}
