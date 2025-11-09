// api/vat-verify.js
const soap = require('soap');

// URL du service VIES (Officiel de la Commission Européenne)
const VIES_WSDL_URL = 'https://ec.europa.eu/taxation_customs/vies/checkVatService.wsdl';

// Cache pour stocker le client SOAP après l'avoir créé une première fois
let soapClient = null;

async function getSoapClient() {
    if (soapClient) return soapClient;
    
    // Création asynchrone du client SOAP
    soapClient = await soap.createClientAsync(VIES_WSDL_URL);
    return soapClient;
}

module.exports = async (req, res) => {
    res.setHeader('Content-Type', 'application/json');
    res.setHeader('Access-Control-Allow-Origin', '*'); 

    const { country, vat_number } = req.query;

    if (!country || !vat_number) {
        return res.status(400).json({
            success: false,
            error: "Veuillez fournir les paramètres 'country' (e.g., FR) et 'vat_number' (le numéro sans le code pays)."
        });
    }

    try {
        const client = await getSoapClient();
        
        const args = {
            countryCode: country.toUpperCase(),
            vatNumber: vat_number.replace(/\s/g, '').toUpperCase() // Nettoyage de l'entrée
        };

        // Appel asynchrone à la fonction 'checkVat' de l'API VIES
        const result = await client.checkVatAsync(args);
        
        // La réponse VIES est structurée dans un tableau avec un objet à l'index 0
        const vatResult = result[0];

        // 1. Détection de l'erreur VIES (souvent une erreur technique ou un pays invalide)
        if (!vatResult || vatResult.valid === undefined) {
             return res.status(500).json({
                success: false,
                error: "Erreur technique VIES. Le pays ou le numéro est potentiellement mal formaté."
            });
        }
        
        // 2. Transformation de la réponse VIES (XML/SOAP) en JSON simple
        const isRegistered = vatResult.valid;
        
        const output = {
            success: true,
            is_valid: isRegistered,
            country_code: vatResult.countryCode,
            vat_number: vatResult.vatNumber,
            // Ces champs sont renvoyés UNIQUEMENT si le numéro est valide
            trader_name: isRegistered ? vatResult.name : null,
            trader_address: isRegistered ? vatResult.address : null,
            request_date: vatResult.requestDate
        };

        res.status(200).json(output);

    } catch (error) {
        console.error("VIES API Error:", error.message);
        res.status(500).json({
            success: false,
            error: `Échec de la connexion ou erreur VIES : ${error.message}`
        });
    }
};
